"use client";

import { useEffect, useState } from "react";

type RoomSecurityControlsProps = {
  roomId: string;
};

export default function RoomSecurityControls({
  roomId,
}: RoomSecurityControlsProps) {
  const [isLocked, setIsLocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadRoomStatus() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/participants`, {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load room security.");
        }

        if (!cancelled) {
          setIsLocked(Boolean(result.room?.isLocked));
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load room security.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRoomStatus();

    return () => {
      cancelled = true;
    };
  }, [roomId]);

  async function manageRoom(
    action: "lock" | "unlock" | "regenerate-invitation",
  ) {
    setBusy(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(`/api/rooms/${roomId}/manage`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update room security.");
      }

      if (action === "lock" || action === "unlock") {
        setIsLocked(Boolean(result.isLocked));

        setMessage(
          result.isLocked
            ? "Room locked. New guests cannot join."
            : "Room unlocked. Guests can request to join.",
        );
      }

      if (action === "regenerate-invitation") {
        if (!result.invitationPath) {
          throw new Error("The new invitation link was not returned.");
        }

        const invitationUrl = new URL(
          result.invitationPath,
          window.location.origin,
        ).toString();

        try {
          await navigator.clipboard.writeText(invitationUrl);
          setMessage(
            "New invitation created and copied. Your previous invitation link is invalid.",
          );
        } catch {
          setMessage(
            `New invitation created. Copy this link: ${invitationUrl}`,
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-white">Room security</h3>
          <p className="mt-1 text-xs text-white/50">
            Control who can join your private room.
          </p>
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            isLocked
              ? "bg-amber-400/10 text-amber-200"
              : "bg-emerald-400/10 text-emerald-200"
          }`}
        >
          {loading ? "Checking..." : isLocked ? "Locked" : "Unlocked"}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => manageRoom(isLocked ? "unlock" : "lock")}
          className="cc-button cc-button-secondary text-sm disabled:opacity-50"
        >
          {busy ? "Please wait..." : isLocked ? "Unlock room" : "Lock room"}
        </button>

        <button
          type="button"
          disabled={loading || busy}
          onClick={() => manageRoom("regenerate-invitation")}
          className="cc-button cc-button-secondary text-sm disabled:opacity-50"
        >
          Regenerate invitation
        </button>
      </div>

      {message && (
        <p className="mt-3 break-all text-sm text-emerald-200" role="status">
          {message}
        </p>
      )}

      {error && (
        <p className="mt-3 text-sm text-red-300" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
