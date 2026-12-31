# CircleCall — Phase 1

A private browser-based video calling app for small groups. Guests join through an invitation link and display name; the host approves entry. Phase 1 supports up to four people, camera/microphone controls, guest removal, and ending a call for everyone.

## Local development

See [PHASE1_SETUP.md](./PHASE1_SETUP.md) for the complete Windows/PowerShell setup, LiveKit configuration, database migration, cleanup worker, smoke test, and public-deployment requirements.

Start the Next.js app with:

```powershell
npm.cmd run dev
```

Open `http://localhost:3000`.

## Important

The default configuration is local-only. A shareable public deployment requires a persistent application host, a publicly reachable LiveKit media server with WebRTC ports configured, HTTPS/WSS, production secrets, and a scheduler that invokes the protected cleanup endpoint at least once per minute. The current project does not provision hosting or create a public URL.
