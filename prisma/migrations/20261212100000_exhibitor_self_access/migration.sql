-- AlterTable
ALTER TABLE "ExhibitorClaimToken" ADD COLUMN     "sentTo" TEXT;

-- CreateTable
CREATE TABLE "ExhibitorChange" (
    "id" TEXT NOT NULL,
    "exhibitorId" TEXT NOT NULL,
    "by" TEXT NOT NULL,
    "actorId" TEXT,
    "actorLabel" TEXT,
    "ip" TEXT,
    "changes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExhibitorChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExhibitorChange_exhibitorId_createdAt_idx" ON "ExhibitorChange"("exhibitorId", "createdAt");

-- AddForeignKey
ALTER TABLE "ExhibitorChange" ADD CONSTRAINT "ExhibitorChange_exhibitorId_fkey" FOREIGN KEY ("exhibitorId") REFERENCES "Exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

