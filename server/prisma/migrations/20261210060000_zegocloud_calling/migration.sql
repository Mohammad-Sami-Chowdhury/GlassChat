DROP INDEX IF EXISTS "CallSession_streamCallId_key";
ALTER TABLE "CallSession" RENAME COLUMN "streamCallId" TO "zegoRoomId";
CREATE UNIQUE INDEX "CallSession_zegoRoomId_key" ON "CallSession"("zegoRoomId");

ALTER TABLE "CallSession"
  ADD COLUMN "calleeId" TEXT,
  ADD COLUMN "callType" TEXT NOT NULL DEFAULT 'video',
  ADD COLUMN "acceptedAt" TIMESTAMP(3);

UPDATE "CallSession"
SET "status" = 'ended', "endedAt" = COALESCE("endedAt", CURRENT_TIMESTAMP), "activeConversationKey" = NULL
WHERE "status" IN ('created', 'active');

ALTER TABLE "CallSession" ALTER COLUMN "status" SET DEFAULT 'ringing';

CREATE TABLE "CallParticipantLock" (
  "userId" TEXT NOT NULL,
  "callSessionId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CallParticipantLock_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "CallParticipantLock_callSessionId_fkey"
    FOREIGN KEY ("callSessionId") REFERENCES "CallSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CallParticipantLock_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CallParticipantLock_callSessionId_userId_key"
  ON "CallParticipantLock"("callSessionId", "userId");
CREATE INDEX "CallParticipantLock_callSessionId_idx"
  ON "CallParticipantLock"("callSessionId");
