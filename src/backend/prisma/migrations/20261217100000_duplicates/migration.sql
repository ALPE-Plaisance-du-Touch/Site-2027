-- CreateEnum
CREATE TYPE "DuplicateStrength" AS ENUM ('STRONG', 'NAME_ONLY');

-- CreateEnum
CREATE TYPE "DuplicateState" AS ENUM ('PENDING', 'MERGED', 'DISMISSED', 'FAILED');

-- CreateTable
CREATE TABLE "duplicate_group" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "guardianIds" TEXT[],
    "strength" "DuplicateStrength" NOT NULL,
    "criteria" TEXT[],
    "isAcrossFamilies" BOOLEAN NOT NULL,
    "hasSeveralFirstNames" BOOLEAN NOT NULL,
    "proposedKeepId" TEXT,
    "state" "DuplicateState" NOT NULL DEFAULT 'PENDING',
    "detectedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMPTZ(3),
    "decidedById" TEXT,
    "result" TEXT,

    CONSTRAINT "duplicate_group_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "duplicate_group_key_key" ON "duplicate_group"("key");

-- CreateIndex
CREATE INDEX "duplicate_group_state_detectedAt_idx" ON "duplicate_group"("state", "detectedAt");

-- AddForeignKey
ALTER TABLE "duplicate_group" ADD CONSTRAINT "duplicate_group_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

