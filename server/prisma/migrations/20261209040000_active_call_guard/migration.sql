-- Allow only one active call session per conversation.
ALTER TABLE "CallSession" ADD COLUMN "activeConversationKey" TEXT;
CREATE UNIQUE INDEX "CallSession_activeConversationKey_key" ON "CallSession"("activeConversationKey");
