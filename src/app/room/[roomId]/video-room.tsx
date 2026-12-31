"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ControlBar,
  GridLayout,
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  useTracks,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import "@livekit/components-styles";
import HostApprovalPanel from "./host-approval-panel";
import RoomSecurityControls from "./room-security-controls";

type VideoRoomProps = {
  roomId: string;
};

type ConnectionDetails = {
  token: string;
  serverUrl: string;
  roomName: string;
  displayName: string;
  role: "HOST" | "GUEST";
};

function BasicCallInterface({ role }: { role: "HOST" | "GUEST" }) {
  const tracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
  ]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="lk-grid-layout-wrapper h-full min-h-0 flex-1">
        <GridLayout tracks={tracks}>
          <ParticipantTile />
        </GridLayout>
      </div>
      <ControlBar
        controls={{
          microphone: true,
          camera: true,
          screenShare: false,
          chat: false,
          settings: false,
          leave: role === "GUEST",
        }}
      />
      <RoomAudioRenderer />
    </div>
  );
}

export default function VideoRoom({ roomId }: VideoRoomProps) {
  const router = useRouter();
  const [connection, setConnection] = useState<ConnectionDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [roomClosed, setRoomClosed] = useState(false);
  const [showHostControls, setShowHostControls] = useState(false);
  const [waitingCount, setWaitingCount] = useState(0);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteNotice, setInviteNotice] = useState("");
  const [endingCall, setEndingCall] = useState(false);
  const [endError, setEndError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function connectToCall() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/token`, {
          method: "POST",
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "You cannot enter this call.");
        }

        if (!cancelled) {
          setConnection(result as ConnectionDetails);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to connect to the video room.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    connectToCall();

    return () => {
      cancelled = true;
    };
  }, [roomId]);

  useEffect(() => {
    if (
      !connection ||
      connection.role !== "HOST" ||
      disconnected ||
      roomClosed ||
      error
    )
      return;

    let cancelled = false;

    async function sendHeartbeat() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/heartbeat`, {
          method: "POST",
          cache: "no-store",
        });

        if (!cancelled && response.status === 410) {
          setRoomClosed(true);
        }
      } catch {
        // Temporary network failures are tolerated within the reconnect grace period.
      }
    }

    void sendHeartbeat();
    const interval = window.setInterval(() => void sendHeartbeat(), 20_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void sendHeartbeat();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [connection, disconnected, error, roomClosed, roomId]);

  useEffect(() => {
    if (!connection || connection.role !== "HOST") return;

    let cancelled = false;

    async function checkWaitingRequests() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/participants`, {
          cache: "no-store",
        });

        if (!response.ok) return;

        const result = await response.json();

        if (cancelled) return;

        const waiting = (result.participants ?? []).filter(
          (participant: { status: string }) => participant.status === "WAITING",
        );

        setWaitingCount(waiting.length);
      } catch {
        // Keep the last known count during temporary network errors.
      }
    }

    checkWaitingRequests();

    const interval = window.setInterval(checkWaitingRequests, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [connection, roomId]);

  useEffect(() => {
    if (!connection || connection.role !== "GUEST") return;

    let cancelled = false;

    async function checkGuestStatus() {
      try {
        const response = await fetch(`/api/rooms/${roomId}/status`, {
          cache: "no-store",
        });

        const result = await response.json();

        if (cancelled) return;

        if (result.status === "REMOVED") {
          setRemoved(true);
        } else if (result.status === "ROOM_CLOSED") {
          setRoomClosed(true);
        }
      } catch {
        // Ignore temporary network errors.
      }
    }

    checkGuestStatus();

    const interval = window.setInterval(checkGuestStatus, 2500);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [connection, roomId]);

  async function endRoomOnServer() {
    const response = await fetch(`/api/rooms/${roomId}/end`, {
      method: "POST",
      cache: "no-store",
      keepalive: true,
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Unable to end the call.");
    }
  }

  async function endCall() {
    const confirmed = window.confirm(
      "End this call for everyone? All guests will be disconnected and the invitation link will stop working.",
    );

    if (!confirmed) return;

    setEndingCall(true);
    setEndError("");

    try {
      await endRoomOnServer();
      window.localStorage.removeItem("cc_active_room_id");
      router.push("/");
    } catch (err) {
      setEndingCall(false);
      setEndError(
        err instanceof Error ? err.message : "Unable to end the call.",
      );
    }
  }

  function handleDisconnected() {
    // Do not end the room immediately. A lost connection or closed tab
    // starts the two-minute host reconnection grace period instead.
    setDisconnected(true);
  }

  async function getCurrentInvitationUrl() {
    const response = await fetch(`/api/rooms/${roomId}/manage`, {
      method: "GET",
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || !result.invitationPath) {
      throw new Error(
        result.error || "Unable to retrieve the invitation link.",
      );
    }

    return new URL(result.invitationPath, window.location.origin).toString();
  }

  async function copyInvitation() {
    setInviteBusy(true);
    setInviteNotice("");

    try {
      const invitationUrl = await getCurrentInvitationUrl();

      await navigator.clipboard.writeText(invitationUrl);

      setInviteNotice("Invitation link copied. Send it to your guests.");
    } catch (err) {
      setInviteNotice(
        err instanceof Error
          ? err.message
          : "Unable to copy the invitation link.",
      );
    } finally {
      setInviteBusy(false);
    }
  }

  async function shareInvitation() {
    setInviteBusy(true);
    setInviteNotice("");

    try {
      const invitationUrl = await getCurrentInvitationUrl();

      if (navigator.share) {
        await navigator.share({
          title: "Join my CircleCall",
          text: "Join my private video call on CircleCall.",
          url: invitationUrl,
        });

        setInviteNotice("Invitation shared.");
      } else {
        await navigator.clipboard.writeText(invitationUrl);
        setInviteNotice(
          "Sharing isn't available in this browser. Invitation link copied instead.",
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }

      setInviteNotice(
        err instanceof Error
          ? err.message
          : "Unable to share the invitation link.",
      );
    } finally {
      setInviteBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="cc-background flex min-h-screen items-center justify-center px-5">
        <div className="cc-card rounded-2xl p-8 text-center">
          <div className="text-3xl">🎥</div>
          <h1 className="mt-4 text-xl font-semibold">Preparing your call...</h1>
          <p className="mt-2 text-sm text-white/60">
            Checking your room access.
          </p>
        </div>
      </main>
    );
  }

  if (removed || roomClosed || error || !connection || disconnected) {
    const title = removed
      ? "You've been removed from the call"
      : roomClosed
        ? "This room is closed"
        : disconnected
          ? connection?.role === "HOST"
            ? "Your connection ended"
            : "You left the call"
          : "Unable to enter the call";

    const message = removed
      ? "The host has ended your access to this room."
      : roomClosed
        ? "The host has ended this video call."
        : disconnected
          ? connection?.role === "HOST"
            ? "Your room will remain available for two minutes while you reconnect. If you do not return, everyone will be disconnected and the room will be deleted."
            : "Your video connection has ended."
          : error || "Your room access could not be verified.";

    return (
      <main className="cc-background flex min-h-screen items-center justify-center px-5">
        <div className="cc-card w-full max-w-md rounded-2xl p-8 text-center">
          <div className="text-3xl">{removed || roomClosed ? "🚪" : "👋"}</div>
          <h1 className="mt-4 text-2xl font-semibold">{title}</h1>
          <p className="mt-3 text-sm text-white/60">{message}</p>
          <Link
            href="/"
            className="cc-button cc-button-secondary mt-6 inline-block"
          >
            {connection?.role === "HOST"
              ? "Back to dashboard"
              : "Back to CircleCall"}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="cc-background min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Link href="/" className="cc-brand text-xl font-bold">
          CircleCall
        </Link>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-1 text-sm text-white/60">
            {connection.displayName}
          </span>

          {connection.role === "HOST" && (
            <>
              <button
                type="button"
                onClick={copyInvitation}
                disabled={inviteBusy || endingCall}
                className="cc-button cc-button-secondary text-sm disabled:opacity-50"
              >
                {inviteBusy ? "Please wait..." : "Copy invite"}
              </button>

              <button
                type="button"
                onClick={shareInvitation}
                disabled={inviteBusy || endingCall}
                className="cc-button cc-button-secondary text-sm disabled:opacity-50"
              >
                Share invite
              </button>

              <button
                type="button"
                onClick={() => setShowHostControls((current) => !current)}
                disabled={endingCall}
                aria-expanded={showHostControls}
                aria-label={
                  waitingCount > 0
                    ? `Manage guests, ${waitingCount} waiting requests`
                    : "Manage guests"
                }
                className={`relative cc-button text-sm transition-colors ${
                  waitingCount > 0
                    ? "border border-amber-300/60 bg-amber-500/20 text-amber-100 shadow-lg shadow-amber-500/10 hover:bg-amber-500/30"
                    : "cc-button-secondary"
                }`}
              >
                {waitingCount > 0 && (
                  <span className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-amber-300" />
                )}

                {showHostControls ? "Close controls" : "Manage guests"}

                {waitingCount > 0 && (
                  <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-amber-300 px-1.5 py-0.5 text-xs font-bold text-[#241900]">
                    {waitingCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={endCall}
                disabled={endingCall}
                className="cc-button border border-red-400/40 bg-red-500/15 text-sm font-semibold text-red-200 transition hover:bg-red-500/25 disabled:opacity-50"
              >
                {endingCall ? "Ending call..." : "End call"}
              </button>
            </>
          )}
        </div>
      </header>

      {connection.role === "HOST" && inviteNotice && (
        <div
          className="px-5 pb-2 text-right text-xs text-white/60"
          role="status"
        >
          {inviteNotice}
        </div>
      )}

      {connection.role === "HOST" && endError && (
        <div className="px-5 pb-2 text-right text-xs text-red-300" role="alert">
          {endError}
        </div>
      )}

      <div className="px-3 pb-4 sm:px-5">
        <div className="flex min-h-[520px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/30">
          <LiveKitRoom
            token={connection.token}
            serverUrl={connection.serverUrl}
            connect={true}
            audio={true}
            video={true}
            onDisconnected={handleDisconnected}
            onError={(err) => {
              const message = err.message.toLowerCase();

              // Ignore expected data-channel errors during intentional shutdown.
              if (
                message.includes("user-initiated abort") ||
                (message.includes("datachannel") && message.includes("abort"))
              ) {
                return;
              }

              setError(err.message);
            }}
            data-lk-theme="default"
            style={{
              display: "flex",
              flexDirection: "column",
              height: "calc(100vh - 90px)",
              minHeight: "520px",
            }}
          >
            {connection.role === "HOST" && showHostControls && (
              <>
                <RoomSecurityControls roomId={roomId} />
                <HostApprovalPanel roomId={roomId} />
              </>
            )}

            <BasicCallInterface role={connection.role} />
          </LiveKitRoom>
        </div>
      </div>
    </main>
  );
}
