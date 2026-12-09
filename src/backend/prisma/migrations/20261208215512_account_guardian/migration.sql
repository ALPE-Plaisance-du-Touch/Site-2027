-- AlterTable
ALTER TABLE "user" ADD COLUMN     "guardianId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "user_guardianId_key" ON "user"("guardianId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "guardian"("id") ON DELETE SET NULL ON UPDATE CASCADE;
