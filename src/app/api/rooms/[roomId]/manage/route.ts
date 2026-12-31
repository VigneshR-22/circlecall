import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";
import {
  createInvitationToken,
  verifyInvitationToken,
} from "@/lib/room-security";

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
        invitationNonce: true,
        expiresAt: true,
      },
    });

    if (!room || room.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Room is not active." },
        { status: 409 },
      );
    }

    if (room.expiresAt <= new Date()) {
      return NextResponse.json({ error: "Room has expired." }, { status: 409 });
    }

    if (room.isLocked) {
      return NextResponse.json(
        { error: "Unlock the room before sharing its invitation." },
        { status: 409 },
      );
    }

    const lifetimeSeconds = Math.floor(
      (room.expiresAt.getTime() - Date.now()) / 1000,
    );

    if (lifetimeSeconds < 60) {
      return NextResponse.json(
        { error: "Room is too close to expiry." },
        { status: 409 },
      );
    }

    // Recreate a signed link using the room's current nonce.
    // This does not invalidate invitations already shared.
    const invitationToken = createInvitationToken(
      roomId,
      lifetimeSeconds,
      room.invitationNonce,
    );

    const claims = verifyInvitationToken(invitationToken);

    if (!claims || claims.nonce !== room.invitationNonce) {
      throw new Error("Current invitation could not be verified.");
    }

    return NextResponse.json(
      {
        success: true,
        invitationPath: `/join?token=${encodeURIComponent(invitationToken)}`,
        expiresAt: room.expiresAt.toISOString(),
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Unable to retrieve room invitation:", error);

    return NextResponse.json(
      { error: "Unable to retrieve this room's invitation." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const origin = request.headers.get("origin");

    if (origin && new URL(origin).origin !== request.nextUrl.origin) {
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 },
      );
    }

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

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("action" in body) ||
      typeof body.action !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid management action." },
        { status: 400 },
      );
    }

    const action = body.action;

    if (
      action !== "lock" &&
      action !== "unlock" &&
      action !== "regenerate-invitation"
    ) {
      return NextResponse.json(
        { error: "Unsupported management action." },
        { status: 400 },
      );
    }

    const room = await prisma.room.findUnique({
      where: { id: roomId },
      select: {
        status: true,
        expiresAt: true,
      },
    });

    if (!room || room.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Room is not active." },
        { status: 409 },
      );
    }

    if (room.expiresAt <= new Date()) {
      return NextResponse.json({ error: "Room has expired." }, { status: 409 });
    }

    if (action === "lock" || action === "unlock") {
      const result = await prisma.room.updateMany({
        where: {
          id: roomId,
          status: "ACTIVE",
          expiresAt: { gt: new Date() },
        },
        data: {
          isLocked: action === "lock",
        },
      });

      if (result.count !== 1) {
        return NextResponse.json(
          { error: "Room could not be updated." },
          { status: 409 },
        );
      }

      return NextResponse.json(
        {
          success: true,
          isLocked: action === "lock",
        },
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const lifetimeSeconds = Math.floor(
      (room.expiresAt.getTime() - Date.now()) / 1000,
    );

    if (lifetimeSeconds < 60) {
      return NextResponse.json(
        { error: "Room is too close to expiry." },
        { status: 409 },
      );
    }

    const invitationToken = createInvitationToken(roomId, lifetimeSeconds);

    const claims = verifyInvitationToken(invitationToken);

    if (!claims) {
      throw new Error("Generated invitation could not be verified.");
    }

    const updated = await prisma.room.updateMany({
      where: {
        id: roomId,
        status: "ACTIVE",
        expiresAt: { gt: new Date() },
      },
      data: {
        invitationNonce: claims.nonce,
      },
    });

    if (updated.count !== 1) {
      return NextResponse.json(
        { error: "Invitation could not be regenerated." },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        invitationPath: `/join?token=${encodeURIComponent(invitationToken)}`,
        expiresAt: room.expiresAt.toISOString(),
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Room management failed:", error);

    return NextResponse.json(
      { error: "Unable to manage this room." },
      { status: 500 },
    );
  }
}
