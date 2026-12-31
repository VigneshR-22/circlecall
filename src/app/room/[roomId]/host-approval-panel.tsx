"use client";

import { useCallback, useEffect, useState } from "react";

type Participant = {
  id: string;
  displayName: string;
  status: string;
  createdAt: string;
  isConnected?: boolean;
};

type HostApprovalPanelProps = {
  roomId: string;
};

export default function HostApprovalPanel({ roomId }: HostApprovalPanelProps) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadParticipants = useCallback(async () => {
    try {
      const response = await fetch(`/api/rooms/${roomId}/participants`, {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load participants.");
      }

      setParticipants(result.participants ?? []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load participants.",
      );
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    let active = true;
    const poll = () => {
      if (active) void loadParticipants();
    };
    const initial = window.setTimeout(poll, 0);
    const interval = window.setInterval(poll, 2500);

    return () => {
      active = false;
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [loadParticipants]);

  async function decideParticipant(
    participantId: string,
    action: "approve" | "reject",
  ) {
    setBusyId(participantId);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/rooms/${roomId}/participants/${participantId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update request.");
      }

      setNotice(
        action === "approve"
          ? "Guest approved. Waiting for them to join."
          : "Guest request rejected.",
      );

      await loadParticipants();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusyId("");
    }
  }

  async function removeParticipant(participant: Participant) {
    const confirmed = window.confirm(
      `Remove ${participant.displayName} from this call?`,
    );

    if (!confirmed) return;

    setBusyId(participant.id);
    setError("");
    setNotice("");

    try {
      const response = await fetch(
        `/api/rooms/${roomId}/participants/${participant.id}/disconnect`,
        {
          method: "POST",
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to remove this guest.");
      }

      setNotice(
        result.disconnected
          ? `${participant.displayName} has been disconnected.`
          : `${participant.displayName}'s room access has been removed.`,
      );

      await loadParticipants();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove this guest.",
      );

      await loadParticipants();
    } finally {
      setBusyId("");
    }
  }

  const waitingParticipants = participants.filter(
    (participant) => participant.status === "WAITING",
  );

  const approvedParticipants = participants.filter(
    (participant) => participant.status === "APPROVED",
  );

  const removedParticipants = participants.filter(
    (participant) => participant.status === "REMOVED",
  );

  return (
    <section className="fixed right-4 top-20 z-[100] flex max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#171329] shadow-2xl shadow-black/50">
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Manage guests</h2>
          <p className="mt-0.5 text-xs text-white/45">
            {waitingParticipants.length > 0
              ? `${waitingParticipants.length} request${
                  waitingParticipants.length === 1 ? "" : "s"
                } waiting`
              : "Manage who can join your call"}
          </p>
        </div>

        <button
          type="button"
          onClick={loadParticipants}
          disabled={loading}
          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-50"
        >
          Refresh
        </button>
      </div>

      <div className="min-h-0 space-y-4 overflow-y-auto p-3">
        {loading && (
          <p className="text-xs text-white/50">Checking participants...</p>
        )}

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200/80">
            Waiting for approval ({waitingParticipants.length})
          </h3>

          {waitingParticipants.length === 0 ? (
            <p className="rounded-lg bg-white/5 px-3 py-2 text-xs text-white/45">
              No pending requests.
            </p>
          ) : (
            waitingParticipants.map((participant) => (
              <div
                key={participant.id}
                className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3"
              >
                <p className="truncate text-sm font-medium text-white">
                  {participant.displayName}
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === participant.id}
                    onClick={() => decideParticipant(participant.id, "approve")}
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {busyId === participant.id ? "Please wait..." : "Approve"}
                  </button>

                  <button
                    type="button"
                    disabled={busyId === participant.id}
                    onClick={() => decideParticipant(participant.id, "reject")}
                    className="flex-1 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-emerald-200/80">
            Approved guests ({approvedParticipants.length})
          </h3>

          {approvedParticipants.length === 0 ? (
            <p className="rounded-lg bg-white/5 px-3 py-2 text-xs text-white/45">
              No approved guests.
            </p>
          ) : (
            approvedParticipants.map((participant) => (
              <div
                key={participant.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm text-white">
                    {participant.displayName}
                  </p>
                  <p
                    className={`mt-0.5 text-xs ${
                      participant.isConnected
                        ? "text-emerald-300"
                        : "text-amber-200/80"
                    }`}
                  >
                    {participant.isConnected
                      ? "● In call"
                      : "○ Approved · not joined"}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyId === participant.id}
                  onClick={() => removeParticipant(participant)}
                  className="shrink-0 rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/20 disabled:opacity-50"
                >
                  {busyId === participant.id ? "Please wait..." : "Remove"}
                </button>
              </div>
            ))
          )}
        </div>

        {removedParticipants.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-white/45">
              Removed guests
            </h3>

            {removedParticipants.map((participant) => (
              <div
                key={participant.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-2"
              >
                <span className="min-w-0 truncate text-sm text-white/60">
                  {participant.displayName}
                </span>

                <button
                  type="button"
                  disabled={busyId === participant.id}
                  onClick={() => removeParticipant(participant)}
                  className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-50"
                >
                  {busyId === participant.id ? "Please wait..." : "Retry"}
                </button>
              </div>
            ))}
          </div>
        )}

        {error && (
          <p
            className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300"
            role="alert"
          >
            {error}
          </p>
        )}

        {notice && (
          <p
            className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300"
            role="status"
          >
            {notice}
          </p>
        )}
      </div>
    </section>
  );
}
