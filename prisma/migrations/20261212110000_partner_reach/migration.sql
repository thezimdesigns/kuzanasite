-- CreateEnum
CREATE TYPE "PartnerReach" AS ENUM ('LOCAL', 'REGIONAL', 'INTERNATIONAL');

-- AlterTable
ALTER TABLE "Partner" ADD COLUMN     "country" TEXT,
ADD COLUMN     "reach" "PartnerReach" NOT NULL DEFAULT 'LOCAL';

