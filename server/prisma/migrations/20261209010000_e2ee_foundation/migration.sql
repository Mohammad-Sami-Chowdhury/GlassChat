-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "encryptionMode" TEXT NOT NULL DEFAULT 'legacy';

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "encryptedPayload" TEXT,
ADD COLUMN     "encryptionVersion" INTEGER,
ADD COLUMN     "isEncrypted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "senderDeviceId" TEXT,
ALTER COLUMN "body" DROP NOT NULL;
