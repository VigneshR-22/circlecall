import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getGuestSession } from "@/lib/room-auth";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { roomId } = await context.params;

    if (!/^[a-f0-9]{32}$/.test(roomId)) {
      return NextResponse.json({ error: "Invalid room." }, { status: 400 });
    }

    const participant = await getGuestSession(roomId);

    if (!participant) {
      const existingRoom = await prisma.room.findUnique({
        where: { id: roomId },
        select: { id: true },
      });

      if (!existingRoom) {
        return NextResponse.json(
          { status: "ROOM_CLOSED" },
          { headers: { "Cache-Control": "no-store" } },
        );
      }

      return NextResponse.json(
        { error: "Guest session not found." },
        { status: 401 },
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

    const isExpired = room.expiresAt <= new Date();

    if (room.status !== "ACTIVE" || isExpired) {
      return NextResponse.json(
        { status: "ROOM_CLOSED" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        status: participant.status,
        room: {
          isLocked: room.isLocked,
          maxParticipants: room.maxParticipants,
        },
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Guest status check failed:", error);

    return NextResponse.json(
      { error: "Unable to check guest status." },
      { status: 500 },
    );
  }
}
