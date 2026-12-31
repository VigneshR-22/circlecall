import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

function hashSecret(secret: string): Buffer {
  return createHash("sha256").update(secret).digest();
}

function matchesSecret(secret: string, storedHash: string): boolean {
  const actual = hashSecret(secret);
  const expected = Buffer.from(storedHash, "hex");

  return expected.length === actual.length && timingSafeEqual(actual, expected);
}

export async function verifyHostSession(roomId: string) {
  const cookieStore = await cookies();
  const cookieName = `cc_host_${roomId}`;
  const secret = cookieStore.get(cookieName)?.value;

  if (!secret) return false;

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    select: { hostSecretHash: true },
  });

  if (!room) return false;

  return matchesSecret(secret, room.hostSecretHash);
}

export async function getGuestSession(roomId: string) {
  const cookieStore = await cookies();
  const value = cookieStore.get(`cc_guest_${roomId}`)?.value;

  if (!value) return null;

  const separator = value.indexOf(".");
  if (separator < 1) return null;

  const participantId = value.slice(0, separator);
  const secret = value.slice(separator + 1);

  if (
    !/^[a-f0-9]{32}$/.test(participantId) ||
    !/^[A-Za-z0-9_-]{32,}$/.test(secret)
  ) {
    return null;
  }

  const participant = await prisma.participant.findUnique({
    where: { id: participantId },
  });

  if (
    !participant ||
    participant.roomId !== roomId ||
    !matchesSecret(secret, participant.participantSecretHash)
  ) {
    return null;
  }

  return participant;
}
