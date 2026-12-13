-- CreateEnum
CREATE TYPE "RepresentativesShown" AS ENUM ('NOTHING', 'HEAD_OF_LIST', 'FULL_LIST');

-- CreateEnum
CREATE TYPE "NameFormat" AS ENUM ('FULL', 'INITIAL');

-- CreateEnum
CREATE TYPE "CandidateRole" AS ENUM ('HEAD_OF_LIST', 'CANDIDATE');

-- CreateEnum
CREATE TYPE "ElectionResult" AS ENUM ('NOT_ELECTED', 'TITULAR', 'SUBSTITUTE');

-- CreateTable
CREATE TABLE "electoral_list" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "schoolYearId" TEXT NOT NULL,
    "registered" INTEGER,
    "voters" INTEGER,
    "blankOrInvalid" INTEGER,
    "seats" INTEGER,
    "seatsAlpe" INTEGER,
    "seatsFcpe" INTEGER,
    "seatsPeep" INTEGER,
    "seatsOther" INTEGER,
    "turnoutPercent" DOUBLE PRECISION,
    "notes" TEXT,
    "shown" "RepresentativesShown" NOT NULL DEFAULT 'NOTHING',
    "nameFormat" "NameFormat" NOT NULL DEFAULT 'INITIAL',
    "contactEmails" TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "electoral_list_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate" (
    "id" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "role" "CandidateRole" NOT NULL DEFAULT 'CANDIDATE',
    "result" "ElectionResult",
    "guardianId" TEXT,
    "notes" TEXT,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "candidate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "electoral_list_schoolId_schoolYearId_key" ON "electoral_list"("schoolId", "schoolYearId");

-- CreateIndex
CREATE INDEX "candidate_listId_position_idx" ON "candidate"("listId", "position");

-- CreateIndex
CREATE INDEX "candidate_guardianId_idx" ON "candidate"("guardianId");

-- AddForeignKey
ALTER TABLE "electoral_list" ADD CONSTRAINT "electoral_list_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "electoral_list" ADD CONSTRAINT "electoral_list_schoolYearId_fkey" FOREIGN KEY ("schoolYearId") REFERENCES "school_year"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate" ADD CONSTRAINT "candidate_listId_fkey" FOREIGN KEY ("listId") REFERENCES "electoral_list"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate" ADD CONSTRAINT "candidate_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Counts are never negative; a turnout is a percentage.
ALTER TABLE "electoral_list" ADD CONSTRAINT "electoral_list_counts_positive" CHECK (
  COALESCE("registered", 0) >= 0 AND COALESCE("voters", 0) >= 0 AND COALESCE("blankOrInvalid", 0) >= 0
  AND COALESCE("seats", 0) >= 0 AND COALESCE("seatsAlpe", 0) >= 0 AND COALESCE("seatsFcpe", 0) >= 0
  AND COALESCE("seatsPeep", 0) >= 0 AND COALESCE("seatsOther", 0) >= 0
  AND ("turnoutPercent" IS NULL OR ("turnoutPercent" >= 0 AND "turnoutPercent" <= 100))
);
