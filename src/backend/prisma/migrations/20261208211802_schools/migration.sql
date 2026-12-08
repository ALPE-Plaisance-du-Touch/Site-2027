-- CreateEnum
CREATE TYPE "SchoolType" AS ENUM ('NURSERY', 'ELEMENTARY', 'PRIMARY', 'MIDDLE', 'HIGH');

-- CreateTable
CREATE TABLE "school" (
    "id" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "SchoolType" NOT NULL,
    "town" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "attachedToId" TEXT,
    "helloAssoLabel" TEXT,
    "postalAddress" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "headName" TEXT,
    "hours" TEXT,
    "size" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "school_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "school_slug_key" ON "school"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "school_helloAssoLabel_key" ON "school"("helloAssoLabel");

-- CreateIndex
CREATE INDEX "school_attachedToId_idx" ON "school"("attachedToId");

-- AddForeignKey
ALTER TABLE "school" ADD CONSTRAINT "school_attachedToId_fkey" FOREIGN KEY ("attachedToId") REFERENCES "school"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
