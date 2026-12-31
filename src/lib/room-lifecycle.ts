import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  getLiveKitRoomName,
  getLiveKitRoomService,
} from "@/lib/livekit-service";

export const HOST_RECONNECT_GRACE_MS = 2 * 60 * 1000;
const CLEANUP_LEASE_MS = 90 * 1000;

async function disconnectAllLiveKitParticipants(roomId: string) {
  const roomService = getLiveKitRoomService();
  const liveKitRoomName = getLiveKitRoomName(roomId);
  const activeRooms = await roomService.listRooms([liveKitRoomName]);

  // A room may never have reached LiveKit (for example, the host closed it
  // from the dashboard before starting a call).
  if (!activeRooms.some((room) => room.name === liveKitRoomName)) {
    return 0;
  }

  const participants = await roomService.listParticipants(liveKitRoomName);

  // DeleteRoom forcibly disconnects every participant and removes the
  // LiveKit room itself, rather than merely removing current participants.
  await roomService.deleteRoom(liveKitRoomName);

  return participants.length;
}

async function cleanupClosedRoom(roomId: string) {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + CLEANUP_LEASE_MS);

  const claim = await prisma.room.updateMany({
    where: {
      id: roomId,
      status: "CLOSED",
      OR: [{ cleanupLeaseUntil: null }, { cleanupLeaseUntil: { lte: now } }],
    },
    data: { cleanupLeaseUntil: leaseUntil },
  });

  if (claim.count !== 1) {
    const stillExists = await prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true },
    });

    return {
      deleted: !stillExists,
      pending: Boolean(stillExists),
      disconnectedCount: 0,
    };
  }

  try {
    const disconnectedCount = await disconnectAllLiveKitParticipants(roomId);

    // Participant rows are removed automatically by the Room relation's
    // onDelete: Cascade rule. No room history is retained.
    await prisma.room.deleteMany({
      where: { id: roomId, status: "CLOSED" },
    });

    return {
      deleted: true,
      pending: false,
      disconnectedCount,
    };
  } catch (error) {
    // Release the lease so the next scheduled cleanup can retry immediately.
    await prisma.room.updateMany({
      where: { id: roomId, status: "CLOSED" },
      data: { cleanupLeaseUntil: new Date(0) },
    });
    throw error;
  }
}

export async function closeAndDeleteRoom(roomId: string) {
  const now = new Date();

  await prisma.room.updateMany({
    where: { id: roomId, status: "ACTIVE" },
    data: {
      status: "CLOSED",
      isLocked: true,
      closedAt: now,
      invitationNonce: randomBytes(16).toString("hex"),
    },
  });

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    select: { status: true },
  });

  if (!room) {
    return { deleted: true, pending: false, disconnectedCount: 0 };
  }

  if (room.status !== "CLOSED") {
    return { deleted: false, pending: true, disconnectedCount: 0 };
  }

  return cleanupClosedRoom(roomId);
}

export async function cleanupInactiveRooms() {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - HOST_RECONNECT_GRACE_MS);

  const candidates = await prisma.room.findMany({
    where: {
      OR: [
        { status: "CLOSED" },
        {
          status: "ACTIVE",
          OR: [
            { expiresAt: { lte: now } },
            { lastHostHeartbeatAt: { lte: staleBefore } },
            {
              lastHostHeartbeatAt: null,
              createdAt: { lte: staleBefore },
            },
          ],
        },
      ],
    },
    select: { id: true, status: true },
    take: 100,
  });

  let deleted = 0;
  let pending = 0;
  let failed = 0;
  let disconnectedCount = 0;

  for (const candidate of candidates) {
    try {
      if (candidate.status === "ACTIVE") {
        // The conditional update prevents a heartbeat arriving after the
        // scan from being overwritten by a stale cleanup decision.
        const closed = await prisma.room.updateMany({
          where: {
            id: candidate.id,
            status: "ACTIVE",
            OR: [
              { expiresAt: { lte: now } },
              { lastHostHeartbeatAt: { lte: staleBefore } },
              {
                lastHostHeartbeatAt: null,
                createdAt: { lte: staleBefore },
              },
            ],
          },
          data: {
            status: "CLOSED",
            isLocked: true,
            closedAt: now,
            invitationNonce: randomBytes(16).toString("hex"),
          },
        });

        if (closed.count !== 1) continue;
      }

      const result = await cleanupClosedRoom(candidate.id);
      if (result.deleted) deleted += 1;
      else if (result.pending) pending += 1;
      disconnectedCount += result.disconnectedCount;
    } catch (error) {
      failed += 1;
      console.error("Automatic room cleanup failed:", candidate.id, error);
    }
  }

  return {
    examined: candidates.length,
    deleted,
    pending,
    failed,
    disconnectedCount,
  };
}
