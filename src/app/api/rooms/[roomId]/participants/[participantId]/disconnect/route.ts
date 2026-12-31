import { NextRequest, NextResponse } from "next/server";
import { RoomServiceClient } from "livekit-server-sdk";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";

type RouteContext = {
  params: Promise<{
    roomId: string;
    participantId: string;
  }>;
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

    const { roomId, participantId } = await context.params;

    if (
      !/^[a-f0-9]{32}$/.test(roomId) ||
      !/^[a-f0-9]{32}$/.test(participantId)
    ) {
      return NextResponse.json(
        { error: "Invalid room or participant." },
        { status: 400 },
      );
    }

    if (!(await verifyHostSession(roomId))) {
      return NextResponse.json(
        { error: "Host access required." },
        { status: 403 },
      );
    }

    const participant = await prisma.participant.findFirst({
      where: { id: participantId, roomId },
      select: { id: true, status: true },
    });

    if (!participant) {
      return NextResponse.json(
        { error: "Participant not found." },
        { status: 404 },
      );
    }

    if (participant.status === "APPROVED") {
      await prisma.participant.updateMany({
        where: {
          id: participantId,
          roomId,
          status: "APPROVED",
        },
        data: { status: "REMOVED" },
      });
    } else if (participant.status !== "REMOVED") {
      return NextResponse.json(
        {
          error:
            "Only approved or previously removed guests can be disconnected.",
        },
        { status: 409 },
      );
    }

    const serverUrl = process.env.LIVEKIT_URL;
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;

    if (!serverUrl || !apiKey || !apiSecret) {
      throw new Error("LiveKit server configuration is incomplete.");
    }

    if (!/^wss?:\/\//.test(serverUrl)) {
      throw new Error("Invalid LiveKit server URL.");
    }

    const roomService = new RoomServiceClient(
      serverUrl.replace(/^ws/, "http"),
      apiKey,
      apiSecret,
    );

    const liveKitRoomName = `circlecall-${roomId}`;

    const liveKitParticipants =
      await roomService.listParticipants(liveKitRoomName);

    const isConnected = liveKitParticipants.some(
      (item) => item.identity === participantId,
    );

    if (isConnected) {
      await roomService.removeParticipant(liveKitRoomName, participantId);
    }

    return NextResponse.json(
      {
        success: true,
        status: "REMOVED",
        disconnected: isConnected,
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("LiveKit participant removal failed:", error);

    return NextResponse.json(
      { error: "Unable to disconnect this participant." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
