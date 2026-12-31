import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";

type RouteContext = {
  params: Promise<{ roomId: string }>;
};

export async function POST(request: NextRequest, context: RouteContext) {
  const origin = request.headers.get("origin");

  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json(
      { error: "Request not allowed." },
      { status: 403 },
    );
  }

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

    const now = new Date();
    const updated = await prisma.room.updateMany({
      where: {
        id: roomId,
        status: "ACTIVE",
        expiresAt: { gt: now },
      },
      data: { lastHostHeartbeatAt: now },
    });

    if (updated.count !== 1) {
      return NextResponse.json(
        { error: "This room is no longer active." },
        { status: 410 },
      );
    }

    return NextResponse.json(
      { success: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Host heartbeat failed:", error);
    return NextResponse.json(
      { error: "Unable to update host presence." },
      { status: 500 },
    );
  }
}
