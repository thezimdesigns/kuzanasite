-- CreateEnum
CREATE TYPE "ShareTarget" AS ENUM ('NEWS', 'DOCUMENT', 'REPORT');

-- CreateEnum
CREATE TYPE "ShareEvent" AS ENUM ('CODE_SENT', 'CODE_WRONG', 'OPENED', 'FILE', 'REFUSED');

-- AlterEnum
ALTER TYPE "PublishStatus" ADD VALUE 'PRIVATE';

-- CreateTable
CREATE TABLE "ShareLink" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "target" "ShareTarget" NOT NULL,
    "targetId" TEXT NOT NULL,
    "recipientName" TEXT NOT NULL,
    "recipientEmail" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "views" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareCode" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShareAccess" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "event" "ShareEvent" NOT NULL,
    "networkHash" TEXT,
    "country" TEXT,
    "deviceClass" TEXT,
    "browserFamily" TEXT,
    "deleteAfter" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShareAccess_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ShareLink_tokenHash_key" ON "ShareLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ShareLink_target_targetId_idx" ON "ShareLink"("target", "targetId");

-- CreateIndex
CREATE INDEX "ShareCode_linkId_createdAt_idx" ON "ShareCode"("linkId", "createdAt");

-- CreateIndex
CREATE INDEX "ShareAccess_linkId_at_idx" ON "ShareAccess"("linkId", "at");

-- CreateIndex
CREATE INDEX "ShareAccess_deleteAfter_idx" ON "ShareAccess"("deleteAfter");

-- AddForeignKey
ALTER TABLE "ShareCode" ADD CONSTRAINT "ShareCode_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ShareLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareAccess" ADD CONSTRAINT "ShareAccess_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "ShareLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

