-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('PENDING', 'VALIDATED', 'REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentMeans" AS ENUM ('CARD', 'CHEQUE', 'CASH');

-- CreateEnum
CREATE TYPE "MembershipOrigin" AS ENUM ('HELLOASSO', 'WORDPRESS', 'MANUAL');

-- CreateTable
CREATE TABLE "membership" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL,
    "helloAssoRef" TEXT,
    "status" "MembershipStatus" NOT NULL,
    "paymentMeans" "PaymentMeans" NOT NULL,
    "rate" TEXT,
    "feeCents" INTEGER NOT NULL DEFAULT 0,
    "donationCents" INTEGER NOT NULL DEFAULT 0,
    "paymentReceivedAt" TIMESTAMPTZ(3),
    "paymentReceivedById" TEXT,
    "payerEmail" TEXT,
    "origin" "MembershipOrigin" NOT NULL,
    "comment" TEXT,
    "doubleMailedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "membership_helloAssoRef_key" ON "membership"("helloAssoRef");

-- CreateIndex
CREATE INDEX "membership_familyId_idx" ON "membership"("familyId");

-- CreateIndex
CREATE INDEX "membership_schoolYearId_status_idx" ON "membership"("schoolYearId", "status");

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "family"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "school_year"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_paymentReceivedById_fkey" FOREIGN KEY ("paymentReceivedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Amounts are never negative.
ALTER TABLE "membership" ADD CONSTRAINT "membership_amounts_positive" CHECK ("feeCents" >= 0 AND "donationCents" >= 0);
