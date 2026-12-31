import { NextRequest, NextResponse } from "next/server";
import { validateInvitationToken } from "@/lib/invitation-service";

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

  // Keep this endpoint's request body small.
  const contentLength = Number(request.headers.get("content-length") ?? "0");

  if (contentLength > 4096) {
    return NextResponse.json({ error: "Request too large." }, { status: 413 });
  }

  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("token" in body) ||
      typeof body.token !== "string" ||
      body.token.length === 0 ||
      body.token.length > 2048
    ) {
      return NextResponse.json(
        { valid: false, error: "Invalid invitation." },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    const invitation = await validateInvitationToken(body.token);

    if (!invitation) {
      return NextResponse.json(
        { valid: false, error: "This invitation is invalid or unavailable." },
        {
          status: 404,
          headers: {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
          },
        },
      );
    }

    return NextResponse.json(
      {
        valid: true,
        room: invitation,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  } catch (error) {
    console.error("Invitation validation failed:", error);

    return NextResponse.json(
      { error: "Unable to validate this invitation right now." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
