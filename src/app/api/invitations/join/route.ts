import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { validateInvitationToken } from "@/lib/invitation-service";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return NextResponse.json(
          { error: "Invalid request origin." },
          { status: 403 },
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 },
      );
    }
  }

  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("token" in body) ||
      !("displayName" in body) ||
      typeof body.token !== "string" ||
      typeof body.displayName !== "string" ||
      body.token.length > 2048
    ) {
      return NextResponse.json(
        { error: "Please provide a valid invitation and display name." },
        { status: 400 },
      );
    }

    const displayName = body.displayName.trim();

    if (
      displayName.length < 2 ||
      displayName.length > 30 ||
      /[\u0000-\u001F\u007F]/.test(displayName)
    ) {
      return NextResponse.json(
        { error: "Display name must be 2–30 characters." },
        { status: 400 },
      );
    }

    const invitation = await validateInvitationToken(body.token);

    if (!invitation) {
      return NextResponse.json(
        { error: "This invitation is invalid or unavailable." },
        { status: 404 },
      );
    }

    // Recheck room availability before accepting a request.
    const room = await prisma.room.findFirst({
      where: {
        id: invitation.roomId,
        status: "ACTIVE",
        isLocked: false,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        maxParticipants: true,
      },
    });

    if (!room) {
      return NextResponse.json(
        { error: "This room is no longer accepting requests." },
        { status: 404 },
      );
    }

    // The host occupies one seat.
    // Only approved guests count toward the remaining capacity.
    const approvedCount = await prisma.participant.count({
      where: {
        roomId: room.id,
        status: "APPROVED",
      },
    });

    if (approvedCount >= room.maxParticipants - 1) {
      return NextResponse.json(
        { error: "This room is full." },
        {
          status: 409,
          headers: {
            "Cache-Control": "no-store",
          },
        },
      );
    }

    const participantId = randomBytes(16).toString("hex");
    const participantSecret = randomBytes(32).toString("base64url");

    const participantSecretHash = createHash("sha256")
      .update(participantSecret)
      .digest("hex");

    await prisma.participant.create({
      data: {
        id: participantId,
        roomId: room.id,
        displayName,
        participantSecretHash,
        status: "WAITING",
      },
    });

    const response = NextResponse.json(
      {
        success: true,
        status: "WAITING",
        roomId: room.id,
        participantId,
        message: "Your request has been sent to the host.",
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );

    response.cookies.set(
      `cc_guest_${room.id}`,
      `${participantId}.${participantSecret}`,
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: `/api/rooms/${room.id}`,
        expires: new Date(invitation.expiresAt),
      },
    );

    return response;
  } catch (error) {
    console.error("Guest join request failed:", error);

    return NextResponse.json(
      { error: "Unable to submit your join request right now." },
      { status: 500 },
    );
  }
}
