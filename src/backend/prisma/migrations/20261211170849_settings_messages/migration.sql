-- CreateEnum
CREATE TYPE "ContactTopic" AS ENUM ('ACTION', 'SCHOOL', 'ASSOCIATION', 'MEMBERSHIP', 'OTHER');

-- CreateEnum
CREATE TYPE "ContactMessageState" AS ENUM ('TO_HANDLE', 'HANDLED');

-- AlterEnum
ALTER TYPE "ContentKind" ADD VALUE 'MANDATE';

-- AlterTable
ALTER TABLE "mandate" ADD COLUMN     "photoId" TEXT;

-- CreateTable
CREATE TABLE "settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "contactEmail" TEXT,
    "roleEmails" JSONB NOT NULL DEFAULT '{}',
    "keyFigures" JSONB NOT NULL DEFAULT '[]',
    "facebookUrl" TEXT,
    "instagramUrl" TEXT,
    "linkedinUrl" TEXT,
    "helloAssoOrganization" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_message" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "topic" "ContactTopic" NOT NULL,
    "actionId" TEXT,
    "schoolId" TEXT,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "state" "ContactMessageState" NOT NULL DEFAULT 'TO_HANDLE',
    "handledAt" TIMESTAMPTZ(3),
    "handledById" TEXT,
    "mailedTo" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "contact_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_message_state_receivedAt_idx" ON "contact_message"("state", "receivedAt");

-- CreateIndex
CREATE INDEX "contact_message_actionId_idx" ON "contact_message"("actionId");

-- CreateIndex
CREATE INDEX "contact_message_schoolId_idx" ON "contact_message"("schoolId");

-- CreateIndex
CREATE INDEX "contact_message_handledById_idx" ON "contact_message"("handledById");

-- AddForeignKey
ALTER TABLE "contact_message" ADD CONSTRAINT "contact_message_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "action"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_message" ADD CONSTRAINT "contact_message_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_message" ADD CONSTRAINT "contact_message_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One record of settings, never two.
ALTER TABLE "settings" ADD CONSTRAINT "settings_single" CHECK ("id" = 1);
