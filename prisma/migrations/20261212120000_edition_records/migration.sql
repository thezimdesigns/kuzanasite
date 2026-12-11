-- CreateTable
CREATE TABLE "EditionRecord" (
    "id" TEXT NOT NULL,
    "editionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "takenBy" TEXT,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EditionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EditionRecord_kind_entityId_idx" ON "EditionRecord"("kind", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "EditionRecord_editionId_kind_entityId_key" ON "EditionRecord"("editionId", "kind", "entityId");

-- AddForeignKey
ALTER TABLE "EditionRecord" ADD CONSTRAINT "EditionRecord_editionId_fkey" FOREIGN KEY ("editionId") REFERENCES "Edition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

