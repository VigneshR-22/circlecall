"use client";

import { useEffect, useState } from "react";

type JoinFormProps = {
  token: string;
  roomId: string;
  maxParticipants: number;
};

type JoinStatus =
  "NOT_JOINED" | "WAITING" | "APPROVED" | "REJECTED" | "ROOM_CLOSED";

export default function JoinForm({
  token,
  roomId,
  maxParticipants,
}: JoinFormProps) {
  const [displayName, setDisplayName] = useState("");
  const [status, setStatus] = useState<JoinStatus>("NOT_JOINED");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function joinRoom(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/invitations/join", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          token,
          displayName: displayName.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to join this room.");
      }

      setStatus(result.status as JoinStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (status !== "WAITING") return;

    let cancelled = false;

    async function checkStatus() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/status`, {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to check room status.");
        }

        if (!cancelled) {
          if (
            result.status === "WAITING" ||
            result.status === "APPROVED" ||
            result.status === "REJECTED" ||
            result.status === "ROOM_CLOSED"
          ) {
            setStatus(result.status);
          }
        }
      } catch {
        // A temporary polling failure should not erase the waiting state.
      }
    }

    checkStatus();

    const interval = window.setInterval(checkStatus, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [status, roomId]);

  if (status === "APPROVED") {
    return (
      <div className="space-y-4 text-center">
        <div className="text-4xl">🎉</div>
        <h2 className="text-xl font-semibold">You&apos;re approved!</h2>
        <p className="text-sm text-white/60">
          The host has let you into the room. You&apos;re ready to join the call.
        </p>
        <a
          href={`/room/${roomId}`}
          className="cc-button cc-button-primary inline-block"
        >
          Enter video call
        </a>
      </div>
    );
  }

  if (status === "WAITING") {
    return (
      <div className="space-y-4 text-center">
        <div className="text-4xl">⏳</div>
        <h2 className="text-xl font-semibold">Waiting for approval</h2>
        <p className="text-sm text-white/60">
          The host has received your request. This page will update
          automatically.
        </p>
        <div className="text-xs text-white/40">
          Room capacity: {maxParticipants} participants, including the host.
        </div>
      </div>
    );
  }

  if (status === "REJECTED") {
    return (
      <div className="space-y-4 text-center">
        <div className="text-4xl">🔒</div>
        <h2 className="text-xl font-semibold">Request not approved</h2>
        <p className="text-sm text-white/60">
          The host did not approve your request to join.
        </p>
      </div>
    );
  }

  if (status === "ROOM_CLOSED") {
    return (
      <div className="space-y-4 text-center">
        <div className="text-4xl">🚪</div>
        <h2 className="text-xl font-semibold">This room is closed</h2>
        <p className="text-sm text-white/60">
          Ask the host for a new invitation.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={joinRoom} className="space-y-4">
      <div>
        <label
          htmlFor="displayName"
          className="mb-2 block text-sm font-medium text-white/80"
        >
          Your display name
        </label>
        <input
          id="displayName"
          type="text"
          required
          minLength={2}
          maxLength={30}
          autoComplete="name"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="Enter your name"
          className="cc-input w-full"
        />
      </div>

      <p className="text-xs text-white/40">
        This room supports up to {maxParticipants} participants, including the
        host.
      </p>

      {error && (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || displayName.trim().length < 2}
        className="cc-button cc-button-primary w-full disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Sending request..." : "Request to join"}
      </button>
    </form>
  );
}
