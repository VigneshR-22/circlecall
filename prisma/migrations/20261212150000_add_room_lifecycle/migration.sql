-- Track the host's most recent activity and prevent concurrent cleanup workers.
ALTER TABLE "Room" ADD COLUMN "lastHostHeartbeatAt" DATETIME;
ALTER TABLE "Room" ADD COLUMN "cleanupLeaseUntil" DATETIME;

-- Existing rooms receive a starting heartbeat based on their creation time.
UPDATE "Room"
SET "lastHostHeartbeatAt" = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE "lastHostHeartbeatAt" IS NULL;

CREATE INDEX "Room_status_lastHostHeartbeatAt_idx"
ON "Room"("status", "lastHostHeartbeatAt");
