import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";
import {
  getLiveKitRoomName,
  getLiveKitRoomService,
} from "@/lib/livekit-service";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { roomId } = await context.params;

    if (!/^[a-f0-9]{32}$/.test(roomId)) {
      return NextResponse.json({ error: "Invalid room." }, { status: 400 });
    }

    if (!(await verifyHostSession(roomId))) {
      return NextResponse.json(
        { error: "Host authorization required." },
        { status: 403 },
      );
    }

    const room = await prisma.room.findUnique({
      where: { id: roomId },
      select: {
        status: true,
        isLocked: true,
        maxParticipants: true,
        expiresAt: true,
      },
    });

    if (!room) {
      return NextResponse.json({ error: "Room not found." }, { status: 404 });
    }

    const participants = await prisma.participant.findMany({
      where: { roomId },
      select: {
        id: true,
        displayName: true,
        status: true,
        createdAt: true,
        approvedAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    const roomService = getLiveKitRoomService();

    const liveKitParticipants = await roomService.listParticipants(
      getLiveKitRoomName(roomId),
    );

    const connectedIdentities = new Set(
      liveKitParticipants.map((participant) => participant.identity),
    );

    const participantsWithPresence = participants.map((participant) => ({
      ...participant,
      isConnected: connectedIdentities.has(participant.id),
    }));

    return NextResponse.json(
      {
        room,
        participants: participantsWithPresence,
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Participant list failed:", error);

    return NextResponse.json(
      { error: "Unable to load participants." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
