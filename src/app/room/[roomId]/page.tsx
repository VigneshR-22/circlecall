import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import VideoRoom from "./video-room";

type PageProps = {
  params: Promise<{
    roomId: string;
  }>;
};

async function RoomContent({ params }: PageProps) {
  await connection();

  const { roomId } = await params;

  if (!/^[a-f0-9]{32}$/.test(roomId)) {
    return (
      <main className="cc-background flex min-h-screen items-center justify-center px-5">
        <div className="cc-card rounded-2xl p-8 text-center">
          <h1 className="text-2xl font-semibold">Invalid room</h1>
          <Link
            href="/"
            className="cc-button cc-button-secondary mt-5 inline-block"
          >
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  return <VideoRoom roomId={roomId} />;
}

export default function RoomPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <main className="cc-background flex min-h-screen items-center justify-center">
          <p className="text-white/70">Opening your room...</p>
        </main>
      }
    >
      <RoomContent params={props.params} />
    </Suspense>
  );
}
