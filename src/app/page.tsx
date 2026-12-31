"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const features = [
  {
    number: "01",
    title: "Private rooms",
    description:
      "Invite only the people you want. Your conversations aren't public.",
  },
  {
    number: "02",
    title: "Just four people",
    description:
      "Small, personal conversations without a crowded meeting room.",
  },
  {
    number: "03",
    title: "You stay in control",
    description: "The host decides who can enter and who stays in the room.",
  },
];

export default function Home() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  async function createRoom() {
    setCreating(true);
    setError("");

    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Room creation failed.");
      }

      window.localStorage.setItem("cc_active_room_id", result.roomId);
      router.push(`/room/${result.roomId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create room.");
      setCreating(false);
    }
  }

  return (
    <main className="cc-background min-h-screen overflow-hidden">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-6 sm:px-10">
        {/* Navigation */}
        <header className="flex items-center justify-between py-7">
          <Link href="/" className="text-2xl font-bold tracking-tight">
            <span className="cc-brand">CircleCall</span>
          </Link>

          <span className="rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-gray-300">
            Private by design
          </span>
        </header>

        {/* Hero */}
        <section className="cc-fade-in flex flex-1 flex-col items-center justify-center py-20 text-center">
          <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/10 px-4 py-2 text-sm text-violet-200">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />A little
            space for your people
          </div>

          <h1 className="max-w-4xl text-5xl font-bold leading-tight tracking-tight sm:text-6xl lg:text-7xl">
            Good conversations.
            <br />
            <span className="cc-brand">Just your people.</span>
          </h1>

          <p className="mt-7 max-w-xl text-base leading-8 text-gray-400 sm:text-lg">
            A private place to see, hear and connect with your favourite people.
            No accounts. No crowded meetings. Just you and up to three friends.
          </p>

          {/* Create room directly from the home page */}
          <div className="mt-10 flex w-full flex-col justify-center sm:w-auto">
            <button
              type="button"
              onClick={createRoom}
              disabled={creating}
              className="cc-button cc-button-primary min-w-48 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {creating ? "Creating room..." : "Create a room"}
              {!creating && <span aria-hidden="true"> →</span>}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 max-w-md rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <p className="mt-5 text-xs text-gray-500">
            Free to use · Up to 4 people · No registration
          </p>

          {/* Visual room preview */}
          <div className="cc-card mt-20 w-full max-w-2xl p-5 text-left shadow-2xl shadow-violet-950/20 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-white">
                  Your little corner
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  A glimpse of a CircleCall room
                </p>
              </div>

              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                Private room
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { initials: "Y", color: "from-violet-500 to-indigo-600" },
                { initials: "A", color: "from-pink-500 to-rose-600" },
                { initials: "R", color: "from-cyan-500 to-blue-600" },
                { initials: "S", color: "from-amber-500 to-orange-600" },
              ].map((person, index) => (
                <div
                  key={person.initials}
                  className="flex aspect-square flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.035]"
                >
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${person.color} text-lg font-bold text-white`}
                  >
                    {person.initials}
                  </div>

                  <span className="mt-3 text-xs text-gray-400">
                    {index === 0 ? "You" : `Friend ${index}`}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
              <span className="text-xs text-gray-500">
                Small groups. Better conversations.
              </span>

              <span className="text-xs font-medium text-violet-300">
                4 / 4 spots
              </span>
            </div>
          </div>
        </section>

        {/* Features */}
        <section
          id="how-it-works"
          className="grid gap-4 border-t border-white/10 py-12 sm:grid-cols-3"
        >
          {features.map((feature) => (
            <article key={feature.number} className="rounded-xl p-4">
              <span className="text-xs font-semibold tracking-widest text-violet-400">
                {feature.number}
              </span>

              <h2 className="mt-3 text-base font-semibold text-white">
                {feature.title}
              </h2>

              <p className="mt-2 text-sm leading-6 text-gray-400">
                {feature.description}
              </p>
            </article>
          ))}
        </section>

        {/* About & Developer */}
        <section
          id="about"
          className="border-t border-white/10 py-10"
        >
          <div className="cc-card flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center sm:p-7">
            <div className="max-w-xl">
              <span className="text-xs font-semibold uppercase tracking-widest text-violet-400">
                About CircleCall
              </span>
              <h2 className="mt-2 text-lg font-semibold text-white">
                Built by Vignesh Ramesh
              </h2>
              <p className="mt-2 text-sm leading-6 text-gray-400">
                CircleCall is a lightweight, privacy-first video calling app for
                small groups of up to four people—built with Next.js, Prisma,
                and LiveKit with host-approved entry and no accounts required.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href="https://github.com/VigneshR-22"
                target="_blank"
                rel="noopener noreferrer"
                className="cc-button cc-button-secondary text-sm"
              >
                GitHub Profile
              </a>
              <a
                href="https://github.com/VigneshR-22/circlecall"
                target="_blank"
                rel="noopener noreferrer"
                className="cc-button cc-button-secondary text-sm"
              >
                Source Code
              </a>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="flex flex-col items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-gray-500 sm:flex-row">
          <span>© 2026 CircleCall · Built by Vignesh Ramesh</span>
          <span>Made for the people who matter.</span>
        </footer>
      </div>
    </main>
  );
}
