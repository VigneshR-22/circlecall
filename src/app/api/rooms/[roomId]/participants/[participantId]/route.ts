import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyHostSession } from "@/lib/room-auth";

type RouteContext = {
  params: Promise<{
    roomId: string;
    participantId: string;
  }>;
};

export async function PATCH(request: NextRequest, context: RouteContext) {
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
        { error: "Host authorization required." },
        { status: 403 },
      );
    }

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("action" in body) ||
      (body.action !== "approve" &&
        body.action !== "reject" &&
        body.action !== "remove")
    ) {
      return NextResponse.json(
        { error: "Action must be approve or reject." },
        { status: 400 },
      );
    }

    if (body.action === "reject") {
      const result = await prisma.participant.updateMany({
        where: {
          id: participantId,
          roomId,
          status: "WAITING",
        },
        data: {
          status: "REJECTED",
          rejectedAt: new Date(),
        },
      });

      if (result.count !== 1) {
        return NextResponse.json(
          { error: "Waiting request not found or already handled." },
          { status: 409 },
        );
      }

      return NextResponse.json(
        { success: true, status: "REJECTED" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (body.action === "remove") {
      const result = await prisma.participant.updateMany({
        where: {
          id: participantId,
          roomId,
          status: "APPROVED",
        },
        data: {
          status: "REMOVED",
        },
      });

      if (result.count !== 1) {
        return NextResponse.json(
          { error: "Approved participant not found." },
          { status: 409 },
        );
      }

      return NextResponse.json({
        success: true,
        status: "REMOVED",
      });
    }

    // A single conditional SQL update makes the capacity check and
    // approval one atomic database operation.
    const now = new Date();

    const updated = await prisma.$executeRaw`
  UPDATE "Participant"
  SET "status" = 'APPROVED',
      "approvedAt" = ${now}
  WHERE "id" = ${participantId}
    AND "roomId" = ${roomId}
    AND "status" = 'WAITING'
    AND EXISTS (
      SELECT 1
      FROM "Room" AS r
      WHERE r."id" = ${roomId}
        AND r."status" = 'ACTIVE'
        AND r."isLocked" = false
        AND r."expiresAt" > ${now}
        AND (
          SELECT COUNT(*)
          FROM "Participant" AS p
          WHERE p."roomId" = r."id"
            AND p."status" = 'APPROVED'
        ) < r."maxParticipants" - 1
    )
`;

    if (updated !== 1) {
      return NextResponse.json(
        {
          error:
            "This request cannot be approved. The room may be full, locked, expired, or the request may already have been handled.",
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { success: true, status: "APPROVED" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Participant decision failed:", error);

    return NextResponse.json(
      { error: "Unable to update this join request." },
      { status: 500 },
    );
  }
}
