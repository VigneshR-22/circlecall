import "server-only";

import { RoomServiceClient } from "livekit-server-sdk";

export function getLiveKitRoomName(roomId: string) {
  return `circlecall-${roomId}`;
}

export function getLiveKitConfig() {
  const serverUrl = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!serverUrl || !apiKey || !apiSecret) {
    throw new Error("LiveKit server configuration is incomplete.");
  }

  if (!/^wss?:\/\//.test(serverUrl)) {
    throw new Error("LIVEKIT_URL must use ws:// or wss://.");
  }

  return { serverUrl, apiKey, apiSecret };
}

export function getLiveKitRoomService() {
  const { serverUrl, apiKey, apiSecret } = getLiveKitConfig();

  return new RoomServiceClient(
    serverUrl.replace(/^ws/, "http"),
    apiKey,
    apiSecret,
  );
}
