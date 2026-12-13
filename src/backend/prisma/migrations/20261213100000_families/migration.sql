-- CreateEnum
CREATE TYPE "GuardianRank" AS ENUM ('FIRST', 'SECOND');

-- CreateEnum
CREATE TYPE "CareersForumStatus" AS ENUM ('TO_CONTACT', 'CONTACTED', 'SPEAKS', 'DECLINED');

-- CreateEnum
CREATE TYPE "SchoolLevel" AS ENUM ('PS', 'MS', 'GS', 'CP', 'CE1', 'CE2', 'CM1', 'CM2', 'SIXIEME', 'CINQUIEME', 'QUATRIEME', 'TROISIEME', 'SECONDE', 'PREMIERE', 'TERMINALE');

-- AlterTable
ALTER TABLE "guardian" ADD COLUMN     "careersForum" "CareersForumStatus",
ADD COLUMN     "channelInvitedAt" TIMESTAMPTZ(3),
ADD COLUMN     "familyId" TEXT,
ADD COLUMN     "occupation" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "rank" "GuardianRank";

-- CreateTable
CREATE TABLE "family" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "family_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child" (
    "id" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "schoolId" TEXT,
    "otherSchool" TEXT,
    "level" "SchoolLevel",
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "child_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "family_name_idx" ON "family"("name");

-- CreateIndex
CREATE INDEX "child_schoolId_idx" ON "child"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "child_familyId_rank_key" ON "child"("familyId", "rank");

-- CreateIndex
CREATE INDEX "guardian_email_idx" ON "guardian"("email");

-- CreateIndex
CREATE INDEX "guardian_phone_idx" ON "guardian"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "guardian_familyId_rank_key" ON "guardian"("familyId", "rank");

-- AddForeignKey
ALTER TABLE "guardian" ADD CONSTRAINT "guardian_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "family"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child" ADD CONSTRAINT "child_familyId_fkey" FOREIGN KEY ("familyId") REFERENCES "family"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child" ADD CONSTRAINT "child_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A guardian of a family is its parent 1 or 2; one without a family has no rank.
ALTER TABLE "guardian" ADD CONSTRAINT "guardian_rank_with_family" CHECK (("familyId" IS NULL) = ("rank" IS NULL));

-- A child goes to a school of the list or to one typed in full, and counts from 1.
ALTER TABLE "child" ADD CONSTRAINT "child_school_given" CHECK ("schoolId" IS NOT NULL OR "otherSchool" IS NOT NULL);
ALTER TABLE "child" ADD CONSTRAINT "child_rank_positive" CHECK ("rank" >= 1);
