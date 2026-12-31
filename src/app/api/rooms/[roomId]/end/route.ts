import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";
import { closeAndDeleteRoom } from "@/lib/room-lifecycle";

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
      return NextResponse.json({ error: "Invalid room." }, { status: 400 });
    }

    const existingRoom = await prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true },
    });

    // Treat a repeated end request as successful. The room and its guests
    // have already been removed, so there is nothing left to authorize.
    if (!existingRoom) {
      return NextResponse.json({
        success: true,
        status: "CLOSED",
        deleted: true,
      });
    }

    if (!(await verifyHostSession(roomId))) {
      return NextResponse.json(
        { error: "Host access required." },
        { status: 403 },
      );
    }

    const result = await closeAndDeleteRoom(roomId);

    return NextResponse.json(
      {
        success: true,
        status: "CLOSED",
        deleted: result.deleted,
        cleanupPending: result.pending,
        disconnectedCount: result.disconnectedCount,
      },
      {
        status: result.pending ? 202 : 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Ending CircleCall room failed:", error);

    return NextResponse.json(
      {
        error:
          "The room is closed, but cleanup could not finish yet. It will be retried automatically.",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
