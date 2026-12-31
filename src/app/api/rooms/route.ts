import { NextRequest, NextResponse } from "next/server";
import { createPrivateRoom } from "@/lib/room-service";

export async function POST(request: NextRequest) {
  // Reject cross-origin browser requests.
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
    const room = await createPrivateRoom();

    const cookieName = `cc_host_${room.roomId}`;
    const cookiePath = `/api/rooms/${room.roomId}`;

    const response = NextResponse.json(
      {
        roomId: room.roomId,
        invitationPath: `/join?token=${encodeURIComponent(
          room.invitationToken,
        )}`,
        expiresAt: room.expiresAt.toISOString(),
      },
      { status: 201 },
    );

    response.cookies.set(cookieName, room.hostSecret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: cookiePath,
      expires: room.expiresAt,
    });

    return response;
  } catch (error) {
    console.error("Room creation failed:", error);

    return NextResponse.json(
      { error: "Unable to create a room right now." },
      { status: 500 },
    );
  }
}
