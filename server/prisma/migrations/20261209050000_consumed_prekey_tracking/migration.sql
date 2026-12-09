-- Track consumed prekey identifiers separately so stale client uploads cannot re-publish them.
ALTER TABLE "DeviceKeyBundle"
ADD COLUMN "consumedOneTimePreKeyIds" JSONB NOT NULL DEFAULT '[]'::jsonb;
