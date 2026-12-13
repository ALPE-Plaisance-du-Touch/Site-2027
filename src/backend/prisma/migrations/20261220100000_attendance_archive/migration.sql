-- CreateEnum
CREATE TYPE "ArchiveOrigin" AS ENUM ('GENERATED', 'TYPED');

-- CreateTable
CREATE TABLE "attendance" (
    "eventId" TEXT NOT NULL,
    "guardianId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("eventId","guardianId")
);

-- CreateTable
CREATE TABLE "annual_archive" (
    "firstYear" INTEGER NOT NULL,
    "origin" "ArchiveOrigin" NOT NULL,
    "generatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "counts" JSONB NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "annual_archive_pkey" PRIMARY KEY ("firstYear")
);

-- CreateIndex
CREATE INDEX "attendance_guardianId_idx" ON "attendance"("guardianId");

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE CASCADE ON UPDATE CASCADE;

