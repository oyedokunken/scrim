-- AlterTable
ALTER TABLE "Download"
  ADD COLUMN "format" TEXT,
  ADD COLUMN "confirmedAt" TIMESTAMP(3);

-- Every download before this change was handed out at once, so it counts as confirmed.
UPDATE "Download" SET "confirmedAt" = "createdAt" WHERE "confirmedAt" IS NULL;

-- CreateIndex
CREATE INDEX "Download_confirmedAt_idx" ON "Download"("confirmedAt");
