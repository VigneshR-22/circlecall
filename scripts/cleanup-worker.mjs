import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const baseUrl = (
  process.env.CIRCLECALL_BASE_URL || "http://localhost:3000"
).replace(/\/$/, "");
const envPath = new URL("../.env.local", import.meta.url);

function parseEnvValue(contents, key) {
  const line = contents
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith(`${key}=`));
  if (!line) return "";
  let value = line.slice(line.indexOf("=") + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value;
}

let envContents;
try {
  envContents = await readFile(envPath, "utf8");
} catch {
  console.error(
    "Could not read .env.local. Run this script from the CircleCall project and create .env.local first.",
  );
  process.exit(1);
}

const cronSecret =
  process.env.CRON_SECRET || parseEnvValue(envContents, "CRON_SECRET");
if (!cronSecret || cronSecret.length < 32) {
  console.error(
    "Add a CRON_SECRET of at least 32 characters to .env.local. Do not share it.",
  );
  process.exit(1);
}

console.log(
  `CircleCall cleanup worker is running for ${baseUrl}. Press Ctrl+C to stop.`,
);

while (true) {
  try {
    const response = await fetch(`${baseUrl}/api/maintenance/cleanup`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cronSecret}` },
      cache: "no-store",
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error(
        `Cleanup returned HTTP ${response.status}:`,
        result.error || result,
      );
    } else if (result.examined > 0) {
      console.log("Cleanup result:", result);
    }
  } catch (error) {
    console.error(
      "Cleanup request failed; will retry:",
      error instanceof Error ? error.message : error,
    );
  }

  await delay(30_000);
}
