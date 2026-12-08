-- AlterTable
-- People who downloaded before this change were never sent a confirm link, so they are marked as
-- not needing one and are never deleted for lack of it. Everyone after this gets the default, true.
ALTER TABLE "Person"
  ADD COLUMN "verifyToken" TEXT,
  ADD COLUMN "emailVerifiedAt" TIMESTAMP(3),
  ADD COLUMN "needsVerification" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Person" SET "verifyToken" = gen_random_uuid()::text WHERE "verifyToken" IS NULL;

-- The database makes the token, so code from before this change can still add people.
ALTER TABLE "Person" ALTER COLUMN "verifyToken" SET DEFAULT (gen_random_uuid())::text;
ALTER TABLE "Person" ALTER COLUMN "verifyToken" SET NOT NULL;
ALTER TABLE "Person" ALTER COLUMN "needsVerification" SET DEFAULT true;

-- CreateIndex
CREATE UNIQUE INDEX "Person_verifyToken_key" ON "Person"("verifyToken");

-- CreateIndex
CREATE INDEX "Person_needsVerification_emailVerifiedAt_createdAt_idx" ON "Person"("needsVerification", "emailVerifiedAt", "createdAt");
