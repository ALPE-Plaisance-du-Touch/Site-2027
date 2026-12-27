-- AlterEnum
ALTER TYPE "MediaKind" ADD VALUE 'AUDIO';

-- AlterTable
ALTER TABLE "media" ADD COLUMN "transcript" TEXT;
