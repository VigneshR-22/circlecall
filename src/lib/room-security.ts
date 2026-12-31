import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export interface InvitationClaims {
  roomId: string;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

const ROOM_ID_PATTERN = /^[a-f0-9]{32}$/;
const DEFAULT_INVITATION_LIFETIME = 24 * 60 * 60;

function getInvitationSecret(): string {
  const secret = process.env.CIRCLECALL_INVITE_SECRET;

  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error(
      "CIRCLECALL_INVITE_SECRET must be configured with at least 32 bytes.",
    );
  }

  return secret;
}

export function createRoomId(): string {
  return randomBytes(16).toString("hex");
}

/**
 * Creates a signed invitation.
 * When an existing nonce is supplied, the current invitation remains valid
 * and previously shared links are not invalidated.
 */
export function createInvitationToken(
  roomId: string,
  lifetimeSeconds = DEFAULT_INVITATION_LIFETIME,
  existingNonce?: string,
): string {
  if (!ROOM_ID_PATTERN.test(roomId)) {
    throw new Error("Invalid room identifier.");
  }

  if (
    !Number.isSafeInteger(lifetimeSeconds) ||
    lifetimeSeconds < 60 ||
    lifetimeSeconds > 30 * 24 * 60 * 60
  ) {
    throw new Error("Invalid invitation lifetime.");
  }

  if (existingNonce !== undefined && !/^[a-f0-9]{32}$/.test(existingNonce)) {
    throw new Error("Invalid invitation nonce.");
  }

  const now = Math.floor(Date.now() / 1000);

  const claims: InvitationClaims = {
    roomId,
    issuedAt: now,
    expiresAt: now + lifetimeSeconds,
    nonce: existingNonce ?? randomBytes(16).toString("hex"),
  };

  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");

  const signature = createHmac("sha256", getInvitationSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifyInvitationToken(token: string): InvitationClaims | null {
  try {
    if (typeof token !== "string" || token.length > 2048) {
      return null;
    }

    const parts = token.split(".");

    if (parts.length !== 2) {
      return null;
    }

    const [payload, suppliedSignature] = parts;

    if (
      !/^[A-Za-z0-9_-]+$/.test(payload) ||
      !/^[A-Za-z0-9_-]+$/.test(suppliedSignature)
    ) {
      return null;
    }

    const expectedSignature = createHmac("sha256", getInvitationSecret())
      .update(payload)
      .digest();

    const actualSignature = Buffer.from(suppliedSignature, "base64url");

    if (
      actualSignature.length !== expectedSignature.length ||
      !timingSafeEqual(actualSignature, expectedSignature)
    ) {
      return null;
    }

    const claims: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );

    if (!claims || typeof claims !== "object") {
      return null;
    }

    const data = claims as Record<string, unknown>;

    if (
      typeof data.roomId !== "string" ||
      !ROOM_ID_PATTERN.test(data.roomId) ||
      typeof data.issuedAt !== "number" ||
      !Number.isSafeInteger(data.issuedAt) ||
      typeof data.expiresAt !== "number" ||
      !Number.isSafeInteger(data.expiresAt) ||
      typeof data.nonce !== "string" ||
      !/^[a-f0-9]{32}$/.test(data.nonce)
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);

    if (
      data.issuedAt > now + 60 ||
      data.expiresAt <= now ||
      data.expiresAt <= data.issuedAt ||
      data.expiresAt - data.issuedAt > 30 * 24 * 60 * 60
    ) {
      return null;
    }

    return data as unknown as InvitationClaims;
  } catch {
    return null;
  }
}
