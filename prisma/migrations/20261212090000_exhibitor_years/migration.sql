-- CreateTable
CREATE TABLE "_ExhibitorYears" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_ExhibitorYears_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "_ExhibitorYears_B_index" ON "_ExhibitorYears"("B");

-- AddForeignKey
ALTER TABLE "_ExhibitorYears" ADD CONSTRAINT "_ExhibitorYears_A_fkey" FOREIGN KEY ("A") REFERENCES "Edition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ExhibitorYears" ADD CONSTRAINT "_ExhibitorYears_B_fkey" FOREIGN KEY ("B") REFERENCES "Exhibitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: every exhibitor exhibited in the edition its record was made for.
INSERT INTO "_ExhibitorYears" ("A", "B") SELECT "editionId", "id" FROM "Exhibitor" ON CONFLICT DO NOTHING;
