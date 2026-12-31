import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { prisma } from "./prisma";
import {
  createRoomId,
  createInvitationToken,
  verifyInvitationToken,
} from "./room-security";
import { MAX_PARTICIPANTS_PER_ROOM } from "./room-config";
import { getLiveKitRoomName, getLiveKitRoomService } from "./livekit-service";

const ROOM_LIFETIME_SECONDS = 24 * 60 * 60;

export async function createPrivateRoom() {
  const capacity = MAX_PARTICIPANTS_PER_ROOM;

  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100) {
    throw new Error("Invalid room capacity configuration.");
  }

  const roomId = createRoomId();
  const hostSecret = randomBytes(32).toString("base64url");

  const hostSecretHash = createHash("sha256").update(hostSecret).digest("hex");

  const invitationToken = createInvitationToken(roomId, ROOM_LIFETIME_SECONDS);

  const invitationClaims = verifyInvitationToken(invitationToken);

  if (!invitationClaims) {
    throw new Error("Could not verify the generated invitation.");
  }

  const expiresAt = new Date(Date.now() + ROOM_LIFETIME_SECONDS * 1000);

  const liveKitRoomName = getLiveKitRoomName(roomId);
  const liveKit = getLiveKitRoomService();

  await prisma.room.create({
    data: {
      id: roomId,
      hostSecretHash,
      invitationNonce: invitationClaims.nonce,
      maxParticipants: capacity,
      status: "ACTIVE",
      isLocked: false,
      expiresAt,
      lastHostHeartbeatAt: new Date(),
    },
  });

  // Explicitly create the media room before issuing any participant tokens.
  // The self-hosted LiveKit server is configured with room.auto_create=false,
  // so an old token cannot recreate a room after CircleCall has deleted it.
  try {
    await liveKit.createRoom({
      name: liveKitRoomName,
      emptyTimeout: ROOM_LIFETIME_SECONDS,
      departureTimeout: 20,
      maxParticipants: capacity,
    });
  } catch (error) {
    // Do not leave a usable invitation in the database if LiveKit is down.
    await prisma.room.deleteMany({ where: { id: roomId } });
    throw error;
  }

  return {
    roomId,
    hostSecret,
    invitationToken,
    expiresAt,
  };
}
