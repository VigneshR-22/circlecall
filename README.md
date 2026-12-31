# CircleCall — Phase 1

A private browser-based video calling app for small groups. Guests join through an invitation link and display name; the host approves entry. Phase 1 supports up to four people, camera/microphone controls, guest removal, and ending a call for everyone.

## Free Permanent Deployment (No Credit Card Required)

CircleCall is configured for **PostgreSQL + LiveKit Cloud + Vercel**:

| Service | Plan | Purpose |
|---|---|---|
| [LiveKit Cloud](https://cloud.livekit.io/) | Free (Build) | Managed WebRTC video/audio SFU + TURN/TLS |
| [Neon](https://neon.tech/) | Free | Serverless PostgreSQL database |
| [Vercel](https://vercel.com/) | Free (Hobby) | Next.js hosting + automatic HTTPS |
| [cron-job.org](https://cron-job.org/) | Free | Calls cleanup endpoint every minute |

### 1. Create a LiveKit Cloud project
1. Sign up at LiveKit Cloud (no credit card required).
2. Create a new project and copy:
   - `LIVEKIT_URL` (`wss://...livekit.cloud`)
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
3. In your LiveKit Cloud project settings, disable **auto-create rooms** if available so deleted rooms cannot be recreated by stale tokens.

### 2. Create a Neon PostgreSQL database
1. Sign up at Neon (no credit card required) and create a project.
2. Copy the PostgreSQL connection string (`DATABASE_URL`).
3. Push the schema from your machine:
   ```powershell
   $env:DATABASE_URL="YOUR_NEON_CONNECTION_STRING"
   npx.cmd prisma migrate deploy
   ```
   *(Or `npx.cmd prisma db push` if starting from an empty database.)*

### 3. Generate secrets
Generate two 32-byte random secrets in PowerShell:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Run this twice — once for `CIRCLECALL_INVITE_SECRET` and once for `CRON_SECRET`.

### 4. Deploy to Vercel
1. Sign up at Vercel with GitHub (no credit card required).
2. Import this repository (`VigneshR-22/circlecall`).
3. Add these Environment Variables in Vercel Project Settings:
   - `DATABASE_URL` — your Neon PostgreSQL URL
   - `LIVEKIT_URL` — your LiveKit Cloud `wss://` URL
   - `LIVEKIT_API_KEY` — your LiveKit Cloud API key
   - `LIVEKIT_API_SECRET` — your LiveKit Cloud API secret
   - `CIRCLECALL_INVITE_SECRET` — random 32-byte secret
   - `CRON_SECRET` — random 32-byte secret
   - `ROOM_MAX_PARTICIPANTS` — `4`
4. Click **Deploy**.

### 5. Set up 1-minute cleanup cron (free)
Vercel's Hobby plan only allows daily crons, so create a free account at [cron-job.org](https://cron-job.org/):
- **URL:** `https://<your-vercel-domain>/api/maintenance/cleanup`
- **Method:** `GET`
- **Schedule:** Every 1 minute
- **Header:** `Authorization: Bearer <your CRON_SECRET>`

## Local development

See [PHASE1_SETUP.md](./PHASE1_SETUP.md) for the original local Windows/PowerShell setup notes. Note that the Prisma schema now targets **PostgreSQL** (`DATABASE_URL` in `.env.local` / `.env` should point to a PostgreSQL database such as Neon).

```powershell
npm.cmd run dev
```

Open `http://localhost:3000`.
