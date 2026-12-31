const configuredLimit = Number.parseInt(
  process.env.ROOM_MAX_PARTICIPANTS ?? "4",
  10,
);

export const MAX_PARTICIPANTS_PER_ROOM =
  Number.isSafeInteger(configuredLimit) &&
  configuredLimit >= 1 &&
  configuredLimit <= 100
    ? configuredLimit
    : 4;
