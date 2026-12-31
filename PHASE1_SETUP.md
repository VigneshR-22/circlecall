# CircleCall Phase 1 — setup and friend testing

This release keeps the 24-hour room/invitation lifetime. A normal call can continue without a shorter call-duration timer. The host must remain present; if the host disappears, guests get a two-minute reconnection grace period before the room is closed.

## What Phase 1 includes

- Private invitation links and display-name-only guest entry.
- Host approval/rejection, room lock, invitation regeneration, and guest removal.
- Up to four participants including the host.
- Camera and microphone controls; screen sharing and chat are not enabled.
- Host can end the call for everyone; guests can leave.
- Host heartbeat, two-minute reconnection grace period, and automatic cleanup.
- No room or participant history. Records are deleted after LiveKit confirms the room is disconnected/deleted. If LiveKit is temporarily unavailable, a closed room row is retained only so cleanup can retry.

## 1. Update local environment

Keep your existing `DATABASE_URL`, `CIRCLECALL_INVITE_SECRET`, `ROOM_MAX_PARTICIPANTS`, and LiveKit environment variables in `.env.local` / `.env` as they are. Do not paste secrets into chat or commit them.

Add this new line to `.env.local`:

```env
CRON_SECRET=PASTE_A_NEW_RANDOM_SECRET_HERE
```

Generate a secret in PowerShell (from any folder):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value directly into `.env.local`. Do not use the sample string literally.

## 2. Configure LiveKit to prevent deleted rooms being recreated by old tokens

The project now includes `livekit.yaml`. It uses the same local development credentials as the existing `.env.local` values (`devkey` / `secret`) and sets `room.auto_create: false`. CircleCall explicitly creates each LiveKit room before issuing join tokens and deletes it during cleanup.

Stop the currently running LiveKit PowerShell process with Ctrl+C. Then start it using the config file in the project:

```powershell
cd C:\livekit
.\livekit-server.exe --config "<path-to-circlecall>\livekit.yaml"
```

If your project is in a different folder, update only the config-file path. Keep this PowerShell window open.

This configuration is for local development only. Do not expose the development key/secret to the internet. A public deployment needs new strong API credentials, TLS, a public LiveKit hostname, and the required WebRTC/UDP network ports.

## 3. Apply the database migration

Open a second PowerShell window:

```powershell
cd <path-to-circlecall>
npx.cmd prisma migrate dev
npx.cmd prisma generate
```

No new npm package was added; this uses the dependencies already installed in your existing project. Restart the Next.js dev server after changing `.env.local`.

The migration adds host heartbeat and cleanup retry fields. It does not delete your existing database.

## 4. Start CircleCall

```powershell
npm.cmd run dev
```

Open `http://localhost:3000`.

## 5. Start the local cleanup worker

Open a third PowerShell window:

```powershell
cd <path-to-circlecall>
npm.cmd run cleanup:dev
```

The worker reads `CRON_SECRET` from `.env.local` and calls the protected cleanup endpoint every 30 seconds. Keep this window open while testing. It never prints the secret.

In production, run the same protected endpoint from a scheduler at least once per minute:

```text
GET /api/maintenance/cleanup
Authorization: Bearer YOUR_CRON_SECRET
```

A daily scheduler is not sufficient for the two-minute reconnection grace period.

## 6. Test with friends

### Local smoke test

1. Create a room and copy the invitation link.
2. Open the link in a private/incognito browser window and enter a guest display name.
3. Approve the guest from the host dashboard or in-call guest panel.
4. Verify both sides can see/hear each other and toggle camera/microphone.
5. Confirm there is no chat or screen-sharing control.
6. End the call as host and confirm the guest is disconnected and the old link no longer works.
7. Create a new room and test guest leave and host reconnect behaviour.

Localhost links work only on the computer running CircleCall. Friends outside your computer cannot use `http://localhost:3000`.

## Important: what is still required before friends can join over the internet

This project is currently configured for local development (`LIVEKIT_URL=ws://127.0.0.1:7880`). To share with friends on other networks, both the Next.js application and LiveKit media server must be reachable over the internet. LiveKit also needs WebRTC media ports (UDP, plus its configured TCP/TLS fallback) reachable; exposing only the website through an HTTP tunnel is not enough for reliable video calls.

For the first public test, use a server with persistent storage for SQLite and a publicly reachable LiveKit deployment. Configure HTTPS for the website, WSS for LiveKit, strong separate production API credentials, and a minute-level cleanup scheduler. Do not deploy this SQLite database to an ephemeral serverless filesystem. No public hosting provider or paid service has been selected or configured by this project.

## Security notes

- Invitation URLs are bearer credentials: anyone who receives/forwards the link can request admission until it expires, is regenerated, or the room is closed.
- Host and guest secrets are stored in HTTP-only cookies; host secrets are not stored in browser local storage.
- LiveKit API credentials and the invitation signing secret stay server-side.
- Join tokens are short-lived and restricted to camera/microphone publishing, subscription, and no data publishing.
- The LiveKit server must use `room.auto_create: false` for the stale-token room-recreation protection to apply.
