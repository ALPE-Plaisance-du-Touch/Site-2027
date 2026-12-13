-- CreateEnum
CREATE TYPE "ChannelPopulation" AS ENUM ('EVERYONE', 'MEMBERS', 'BOARD', 'BUREAU', 'HEADS_OF_LIST');

-- CreateEnum
CREATE TYPE "RequestHandling" AS ENUM ('FREE', 'MANUAL', 'ACCEPT_IF_CONFORM', 'ACCEPT_OR_REFUSE');

-- CreateEnum
CREATE TYPE "ChannelKind" AS ENUM ('COMMUNITY', 'ANNOUNCEMENTS', 'CHANNEL');

-- CreateEnum
CREATE TYPE "ChannelRequestState" AS ENUM ('TO_HANDLE', 'HANDLED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "RequestDecision" AS ENUM ('ACCEPTED', 'REFUSED');

-- CreateEnum
CREATE TYPE "RequestDecidedBy" AS ENUM ('BOT', 'ADMIN');

-- CreateEnum
CREATE TYPE "GapReason" AS ENUM ('UNKNOWN', 'NOT_MEMBER', 'NO_MANDATE', 'NOT_BUREAU', 'NOT_HEAD_OF_LIST');

-- CreateEnum
CREATE TYPE "GapState" AS ENUM ('TO_HANDLE', 'REMINDED', 'TOLERATED', 'REMOVED', 'REGULARISED');

-- CreateTable
CREATE TABLE "community" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "whatsappJid" TEXT NOT NULL,
    "notes" TEXT,
    "schoolId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "community_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel" (
    "id" TEXT NOT NULL,
    "communityId" TEXT,
    "name" TEXT NOT NULL,
    "whatsappJid" TEXT NOT NULL,
    "kind" "ChannelKind",
    "population" "ChannelPopulation" NOT NULL DEFAULT 'EVERYONE',
    "requestHandling" "RequestHandling" NOT NULL DEFAULT 'MANUAL',
    "isMonitored" BOOLEAN NOT NULL DEFAULT false,
    "approvalRequired" BOOLEAN NOT NULL DEFAULT false,
    "participants" INTEGER,
    "memberParticipants" INTEGER,
    "pendingRequests" INTEGER,
    "lastSyncAt" TIMESTAMPTZ(3),
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "channel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_request" (
    "id" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "requesterJid" TEXT NOT NULL,
    "phone" TEXT,
    "requestedAt" TIMESTAMPTZ(3) NOT NULL,
    "state" "ChannelRequestState" NOT NULL DEFAULT 'TO_HANDLE',
    "decision" "RequestDecision",
    "decidedBy" "RequestDecidedBy",
    "decidedAt" TIMESTAMPTZ(3),
    "isConform" BOOLEAN,
    "reason" TEXT,
    "isAfterRefusal" BOOLEAN NOT NULL DEFAULT false,
    "previousRequests" INTEGER NOT NULL DEFAULT 0,
    "guardianId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "channel_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_gap" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "participantJid" TEXT NOT NULL,
    "phone" TEXT,
    "whatsappName" TEXT,
    "reason" "GapReason" NOT NULL,
    "state" "GapState" NOT NULL DEFAULT 'TO_HANDLE',
    "isChannelAdmin" BOOLEAN NOT NULL DEFAULT false,
    "isStillPresent" BOOLEAN NOT NULL DEFAULT true,
    "firstSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
    "notes" TEXT,
    "guardianId" TEXT,
    "notifications" INTEGER NOT NULL DEFAULT 0,
    "lastNotifiedAt" TIMESTAMPTZ(3),
    "notifyRequested" BOOLEAN NOT NULL DEFAULT false,
    "lastNotificationResult" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "channel_gap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "community_whatsappJid_key" ON "community"("whatsappJid");

-- CreateIndex
CREATE UNIQUE INDEX "channel_whatsappJid_key" ON "channel"("whatsappJid");

-- CreateIndex
CREATE INDEX "channel_request_guardianId_idx" ON "channel_request"("guardianId");

-- CreateIndex
CREATE UNIQUE INDEX "channel_request_channelId_requesterJid_key" ON "channel_request"("channelId", "requesterJid");

-- CreateIndex
CREATE UNIQUE INDEX "channel_gap_key_key" ON "channel_gap"("key");

-- CreateIndex
CREATE INDEX "channel_gap_channelId_state_idx" ON "channel_gap"("channelId", "state");

-- CreateIndex
CREATE INDEX "channel_gap_guardianId_idx" ON "channel_gap"("guardianId");

-- AddForeignKey
ALTER TABLE "community" ADD CONSTRAINT "community_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel" ADD CONSTRAINT "channel_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "community"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_request" ADD CONSTRAINT "channel_request_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_request" ADD CONSTRAINT "channel_request_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_gap" ADD CONSTRAINT "channel_gap_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "channel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_gap" ADD CONSTRAINT "channel_gap_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;

