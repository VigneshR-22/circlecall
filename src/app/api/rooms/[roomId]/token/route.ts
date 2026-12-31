import { NextRequest, NextResponse } from "next/server";
import { AccessToken, TrackSource } from "livekit-server-sdk";
import { prisma } from "@/lib/prisma";
import { verifyHostSession, getGuestSession } from "@/lib/room-auth";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (origin && origin !== requestOrigin) {
      return NextResponse.json(
        { error: "Request not allowed." },
        { status: 403 },
      );
    }

    const { roomId } = await context.params;

    if (!/^[a-f0-9]{32}$/.test(roomId)) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    const room = await prisma.room.findUnique({
      where: { id: roomId },
      select: {
        id: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!room || room.status !== "ACTIVE" || room.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: "This room is no longer available." },
        { status: 410 },
      );
    }

    const isHost = await verifyHostSession(roomId);

    let identity: string;
    let displayName: string;
    let role: "HOST" | "GUEST";

    if (isHost) {
      identity = `host-${roomId}`;
      displayName = "Host";
      role = "HOST";
    } else {
      const guest = await getGuestSession(roomId);

      if (!guest || guest.status !== "APPROVED") {
        return NextResponse.json(
          { error: "You have not been approved to join this call." },
          { status: 403 },
        );
      }

      identity = guest.id;
      displayName = guest.displayName;
      role = "GUEST";
    }

    const serverUrl = process.env.LIVEKIT_URL;
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!serverUrl || !apiKey || !apiSecret) {
      throw new Error("LiveKit server configuration is incomplete.");
    }

    if (!/^wss?:\/\//.test(serverUrl)) {
      throw new Error("LIVEKIT_URL must use ws:// or wss://.");
    }

    const remainingSeconds = Math.floor(
      (room.expiresAt.getTime() - Date.now()) / 1000,
    );

    // Self-hosted LiveKit does not support server-side token revocation.
    // Keep access tokens short-lived to limit reuse after room closure.
    const tokenLifetime = Math.min(30, remainingSeconds);

    if (tokenLifetime < 10) {
      return NextResponse.json(
        { error: "This room is about to expire." },
        { status: 410 },
      );
    }

    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity,
      name: displayName,
      ttl: tokenLifetime,
    });

    accessToken.addGrant({
      roomJoin: true,
      room: `circlecall-${room.id}`,
      canPublish: true,
      canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
      canSubscribe: true,
      canPublishData: false,
    });

    const token = await accessToken.toJwt();

    return NextResponse.json(
      {
        token,
        serverUrl,
        roomName: `circlecall-${room.id}`,
        displayName,
        role,
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  } catch (error) {
    console.error("LiveKit token generation failed:", error);

    return NextResponse.json(
      { error: "Unable to prepare your video call." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
