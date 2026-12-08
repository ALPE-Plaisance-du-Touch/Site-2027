-- CreateEnum
CREATE TYPE "MandateFunction" AS ENUM ('PRESIDENT', 'VICE_PRESIDENT_HIGH', 'VICE_PRESIDENT_MIDDLE', 'VICE_PRESIDENT_PRIMARY', 'TREASURER', 'DEPUTY_TREASURER', 'SECRETARY', 'DEPUTY_SECRETARY', 'WEBMASTER', 'COMMUNICATION', 'TECHNICAL_COMMISSION', 'MENU_COMMISSION', 'BOARD_MEMBER');

-- CreateEnum
CREATE TYPE "GoverningBody" AS ENUM ('BUREAU', 'BOARD');

-- CreateTable
CREATE TABLE "guardian" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "guardian_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mandate" (
    "id" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "guardianId" TEXT,
    "function" "MandateFunction" NOT NULL,
    "body" "GoverningBody" NOT NULL,
    "schoolId" TEXT,
    "functionEmail" TEXT,
    "displayConsentAt" TIMESTAMPTZ(3),
    "position" INTEGER NOT NULL,
    "endedAt" TIMESTAMPTZ(3),
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mandate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guardian_lastName_idx" ON "guardian"("lastName");

-- CreateIndex
CREATE INDEX "mandate_schoolYearId_body_position_idx" ON "mandate"("schoolYearId", "body", "position");

-- CreateIndex
CREATE INDEX "mandate_guardianId_idx" ON "mandate"("guardianId");

-- CreateIndex
CREATE INDEX "mandate_schoolId_idx" ON "mandate"("schoolId");

-- AddForeignKey
ALTER TABLE "mandate" ADD CONSTRAINT "mandate_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "school_year"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mandate" ADD CONSTRAINT "mandate_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mandate" ADD CONSTRAINT "mandate_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
