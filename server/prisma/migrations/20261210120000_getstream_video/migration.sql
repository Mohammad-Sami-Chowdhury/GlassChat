ALTER TABLE "CallSession" RENAME COLUMN "zegoRoomId" TO "streamCallId";
ALTER TABLE "CallSession" ADD COLUMN "streamCallType" TEXT NOT NULL DEFAULT 'default';
