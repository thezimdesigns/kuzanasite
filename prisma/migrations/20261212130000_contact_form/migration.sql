-- CreateTable
CREATE TABLE "ContactDepartment" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "emails" TEXT NOT NULL DEFAULT '',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactReason" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "hint" TEXT,
    "departmentId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactReason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactMessage" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "organisation" TEXT,
    "reasonId" TEXT,
    "reasonLabel" TEXT NOT NULL,
    "departmentId" TEXT,
    "departmentName" TEXT NOT NULL,
    "subject" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "sentTo" TEXT,
    "ip" TEXT,
    "handledById" TEXT,
    "handledBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContactDepartment_key_key" ON "ContactDepartment"("key");

-- CreateIndex
CREATE UNIQUE INDEX "ContactReason_key_key" ON "ContactReason"("key");

-- CreateIndex
CREATE INDEX "ContactMessage_status_createdAt_idx" ON "ContactMessage"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ContactMessage_departmentId_createdAt_idx" ON "ContactMessage"("departmentId", "createdAt");

-- AddForeignKey
ALTER TABLE "ContactReason" ADD CONSTRAINT "ContactReason_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "ContactDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactMessage" ADD CONSTRAINT "ContactMessage_reasonId_fkey" FOREIGN KEY ("reasonId") REFERENCES "ContactReason"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactMessage" ADD CONSTRAINT "ContactMessage_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "ContactDepartment"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Starting set. Messages go to the default team (the technical partner) until
-- staff add departments and point reasons at them in Admin -> Contact.
INSERT INTO "ContactDepartment" ("id", "key", "name", "description", "emails", "isDefault", "active", "sortOrder", "updatedAt")
VALUES ('cdept_technical_partner', 'technical-partner', 'Technical partner (Nhimbe Trust)',
        'Default team: receives every message whose reason has no team of its own.', '', true, true, 0, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "ContactReason" ("id", "key", "label", "hint", "departmentId", "active", "sortOrder", "updatedAt") VALUES
  ('creason_general',     'general',     'General question',              'About KUZANA SCEEZ or the expo week',            NULL, true, 0, CURRENT_TIMESTAMP),
  ('creason_exhibiting',  'exhibiting',  'Exhibiting',                    'Stands, applications and your profile',          NULL, true, 1, CURRENT_TIMESTAMP),
  ('creason_partnership', 'partnership', 'Sponsorship and partnerships',  'Sponsoring, partnering or investing',            NULL, true, 2, CURRENT_TIMESTAMP),
  ('creason_programme',   'programme',   'Speaking or performing',        'Conferences, music, sport and the programme',    NULL, true, 3, CURRENT_TIMESTAMP),
  ('creason_media',       'media',       'Media and press',               'Interviews, accreditation and press material',   NULL, true, 4, CURRENT_TIMESTAMP),
  ('creason_website',     'website',     'Website or technical problem',  'Something on this website is not working',       NULL, true, 5, CURRENT_TIMESTAMP),
  ('creason_privacy',     'privacy',     'Privacy and your data',         'See, correct or delete what we hold about you',  NULL, true, 6, CURRENT_TIMESTAMP),
  ('creason_other',       'other',       'Something else',                NULL,                                             NULL, true, 7, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
