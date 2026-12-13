-- CreateEnum
CREATE TYPE "NotificationResult" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'ERROR');

-- CreateEnum
CREATE TYPE "ProposedChangeState" AS ENUM ('PENDING', 'ACCEPTED', 'REFUSED');

-- CreateTable
CREATE TABLE "helloasso_notification" (
    "id" TEXT NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "eventType" TEXT,
    "body" JSONB NOT NULL,
    "itemRefs" TEXT[],
    "result" "NotificationResult" NOT NULL DEFAULT 'RECEIVED',
    "message" TEXT,
    "processedAt" TIMESTAMPTZ(3),

    CONSTRAINT "helloasso_notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_secret" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_secret_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposed_change" (
    "id" TEXT NOT NULL,
    "guardianId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "currentValue" TEXT,
    "proposedValue" TEXT NOT NULL,
    "membershipId" TEXT,
    "state" "ProposedChangeState" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposed_change_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_HelloAssoNotificationToMembership" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_HelloAssoNotificationToMembership_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "helloasso_notification_receivedAt_idx" ON "helloasso_notification"("receivedAt");

-- CreateIndex
CREATE INDEX "helloasso_notification_result_idx" ON "helloasso_notification"("result");

-- CreateIndex
CREATE INDEX "helloasso_notification_itemRefs_idx" ON "helloasso_notification" USING GIN ("itemRefs");

-- CreateIndex
CREATE INDEX "proposed_change_state_createdAt_idx" ON "proposed_change"("state", "createdAt");

-- CreateIndex
CREATE INDEX "proposed_change_guardianId_idx" ON "proposed_change"("guardianId");

-- CreateIndex
CREATE INDEX "_HelloAssoNotificationToMembership_B_index" ON "_HelloAssoNotificationToMembership"("B");

-- AddForeignKey
ALTER TABLE "proposed_change" ADD CONSTRAINT "proposed_change_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposed_change" ADD CONSTRAINT "proposed_change_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "membership"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposed_change" ADD CONSTRAINT "proposed_change_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_HelloAssoNotificationToMembership" ADD CONSTRAINT "_HelloAssoNotificationToMembership_A_fkey" FOREIGN KEY ("A") REFERENCES "helloasso_notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_HelloAssoNotificationToMembership" ADD CONSTRAINT "_HelloAssoNotificationToMembership_B_fkey" FOREIGN KEY ("B") REFERENCES "membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

