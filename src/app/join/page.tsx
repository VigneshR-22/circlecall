import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { validateInvitationToken } from "@/lib/invitation-service";
import JoinForm from "./join-form";

export const metadata: Metadata = {
  title: "Join a private room | CircleCall",
  referrer: "no-referrer",
};

type PageProps = {
  searchParams: Promise<{
    token?: string | string[];
  }>;
};

async function InvitationContent({ searchParams }: PageProps) {
  await connection();

  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  const invitation = token ? await validateInvitationToken(token) : null;

  return (
    <main className="cc-background flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="cc-brand text-3xl font-bold">CircleCall</div>
          <p className="mt-2 text-sm text-white/50">
            Just our space. Just our people.
          </p>
        </div>

        <section className="cc-card rounded-2xl p-7">
          {!invitation ? (
            <div className="space-y-4 text-center">
              <div className="text-4xl">🔒</div>
              <h1 className="text-2xl font-semibold">Invitation unavailable</h1>
              <p className="text-sm text-white/60">
                This invitation is invalid, expired, or has been revoked.
              </p>
              <Link
                href="/"
                className="cc-button cc-button-secondary inline-block"
              >
                Back to home
              </Link>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="text-center">
                <div className="text-4xl">👋</div>
                <h1 className="mt-3 text-2xl font-semibold">
                  You&apos;ve been invited!
                </h1>
                <p className="mt-2 text-sm text-white/60">
                  This private room can hold up to {invitation.maxParticipants}{" "}
                  participants, including the host.
                </p>
              </div>

              <JoinForm
                token={token}
                roomId={invitation.roomId}
                maxParticipants={invitation.maxParticipants}
              />
            </div>
          )}
        </section>

        <p className="mt-6 text-center text-xs text-white/40">
          Private conversations with the people who matter.
        </p>
      </div>
    </main>
  );
}

export default function JoinPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="cc-background flex min-h-screen items-center justify-center px-5">
          <div className="cc-card rounded-2xl p-8 text-center">
            <p className="text-white/70">Checking your invitation...</p>
          </div>
        </main>
      }
    >
      <InvitationContent searchParams={props.searchParams} />
    </Suspense>
  );
}
