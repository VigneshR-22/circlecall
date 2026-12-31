import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { verifyInvitationToken } from "@/lib/room-security";

/**
 * Checks whether an invitation is currently valid.
 * Returns room details only when every check succeeds.
 */
export async function validateInvitationToken(token: string) {
  const claims = verifyInvitationToken(token);

  if (!claims) {
    return null;
  }

  const room = await prisma.room.findUnique({
    where: {
      id: claims.roomId,
    },
    select: {
      id: true,
      invitationNonce: true,
      maxParticipants: true,
      status: true,
      isLocked: true,
      expiresAt: true,
    },
  });

  if (!room) {
    return null;
  }

  const now = new Date();

  if (
    room.status !== "ACTIVE" ||
    room.isLocked ||
    room.expiresAt <= now ||
    room.invitationNonce !== claims.nonce ||
    claims.expiresAt > Math.floor(room.expiresAt.getTime() / 1000)
  ) {
    return null;
  }

  return {
    roomId: room.id,
    maxParticipants: room.maxParticipants,
    expiresAt: room.expiresAt.toISOString(),
  };
}

/**
 * Invalidates all existing invitations for a room.
 * This is a server-only operation; host authorization must be
 * checked before exposing it through an API endpoint.
 */
export async function revokeRoomInvitation(roomId: string) {
  const result = await prisma.room.updateMany({
    where: {
      id: roomId,
      status: "ACTIVE",
    },
    data: {
      invitationNonce: randomBytes(16).toString("hex"),
    },
  });

  return result.count === 1;
}
