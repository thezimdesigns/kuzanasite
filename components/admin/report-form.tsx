"use client";

import { useState } from "react";
import { saveReport, saveReportCategory } from "@/app/admin/actions/reports";
import { AdminForm } from "@/components/admin/admin-form";
import { RichField } from "@/components/admin/rich-text";
import { Panel } from "@/components/admin/ui";
import { UploadField } from "@/components/admin/upload-field";
import { Button, Checkbox, Field, Input, Select, Textarea, cn } from "@/components/ui";

export type ReportValues = {
  id?: string;
  title: string;
  slug: string;
  intro: string;
  summary: string;
  categoryId: string;
  publishedAt: string;
  heldOn: string;
  location: string;
  publishStatus: string;
  coverKey: string;
  key: string;
  fileName: string;
};

/** Search engines show roughly the first 155 characters of a description. */
const INTRO_IDEAL = [110, 160] as const;

export function ReportForm({
  values: v,
  categories,
  readOnly = false,
}: {
  values: ReportValues;
  categories: { id: string; name: string }[];
  readOnly?: boolean;
}) {
  const [intro, setIntro] = useState(v.intro);
  const n = intro.trim().length;
  const introNote =
    n === 0
      ? ""
      : n < INTRO_IDEAL[0]
        ? "A little short for search results."
        : n > INTRO_IDEAL[1]
          ? "Search results may cut this off."
          : "A good length for search results.";

  return (
    <AdminForm action={saveReport}>
      {(state, pending) => (
        <fieldset disabled={readOnly} className="space-y-6">
          {v.id && <input type="hidden" name="id" value={v.id} />}
          <Panel title="About the report">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Title" required error={state.errors?.title} className="sm:col-span-2">
                <Input name="title" defaultValue={v.title} maxLength={200} />
              </Field>
              <Field
                label="Short introduction"
                required
                className="sm:col-span-2"
                error={state.errors?.intro}
                hint={`One or two sentences. Shown in the list, in search results and when the link is shared. ${n} characters. ${introNote}`}
              >
                <Textarea name="intro" rows={2} maxLength={300} value={intro} onChange={(e) => setIntro(e.target.value)} />
              </Field>
              <Field label="Category">
                <Select name="categoryId" defaultValue={v.categoryId}>
                  <option value="">No category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date of publication" hint="Today if left empty.">
                <Input type="date" name="publishedAt" defaultValue={v.publishedAt} />
              </Field>
              <Field label="Date of the event or meeting" hint="Optional.">
                <Input type="date" name="heldOn" defaultValue={v.heldOn} />
              </Field>
              <Field label="Where it took place" hint="Optional, e.g. ZITF, Bulawayo.">
                <Input name="location" defaultValue={v.location} maxLength={160} />
              </Field>
            </div>
            <RichField
              className="mt-4"
              label="Summary"
              hint="The main points, outcomes and next steps. Shown on the report's page."
              name="summary"
              id="report-summary"
              defaultValue={v.summary}
              minRows={10}
            />
          </Panel>

          <Panel title="Files">
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <UploadField name="file" mode="json" accept="document" label="The report (PDF)" current={v.key} currentName={v.fileName} folder="reports" />
                {state.errors?.file && <p className="mt-1 text-sm font-semibold text-danger">{state.errors.file}</p>}
                {v.key && (
                  <div className="mt-2">
                    <Checkbox name="removeFile" value="1" label="Remove the current PDF" />
                  </div>
                )}
                <p className="mt-2 text-xs text-muted">
                  {v.id
                    ? "Add the QR code on this page to the PDF first, then upload the finished file."
                    : "You can save the details first. The report's QR code appears after saving, ready to add to the PDF."}
                </p>
              </div>
              <div>
                <UploadField name="cover" accept="image" label="Cover image (optional)" current={v.coverKey} folder="reports" maxDim={1600} />
                <p className="mt-2 text-xs text-muted">Portrait works best (4:5), such as the PDF&apos;s first page. Without one, a branded cover is used.</p>
              </div>
            </div>
          </Panel>

          <Panel title="Publishing">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Status" hint="Publishing needs the PDF.">
                <Select name="publishStatus" defaultValue={v.publishStatus}>
                  <option value="DRAFT">Draft: only staff can see it</option>
                  <option value="PRIVATE">Private: only people you send a private link</option>
                  <option value="PUBLISHED">Published</option>
                  <option value="ARCHIVED">Archived: hidden from the list, link still works</option>
                </Select>
              </Field>
              {v.id && (
                <Field label="Web address" hint="Changing it breaks old links to the page. The QR code is not affected." error={state.errors?.slug}>
                  <div className="flex items-center rounded-[var(--radius-control)] border border-line bg-white focus-within:border-green-800">
                    <span className="pl-3 text-sm text-muted">/reports/</span>
                    <Input name="slug" defaultValue={v.slug} className={cn("border-0 pl-0.5 focus:ring-0")} />
                  </div>
                </Field>
              )}
            </div>
          </Panel>

          {!readOnly && (
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : v.id ? "Save report" : "Save and make QR code"}
            </Button>
          )}
        </fieldset>
      )}
    </AdminForm>
  );
}

export function ReportCategoryForm({ values }: { values: { id?: string; name: string; slug: string; description: string; sortOrder: number } }) {
  return (
    <AdminForm action={saveReportCategory} resetOnSuccess={!values.id} className="grid gap-3 sm:grid-cols-[1fr_1fr_6rem]">
      {(state, pending) => (
        <>
          {values.id && <input type="hidden" name="id" value={values.id} />}
          <Field label="Name" required error={state.errors?.name}>
            <Input name="name" defaultValue={values.name} placeholder="e.g. Board meetings" maxLength={80} />
          </Field>
          <Field label="Short name for links" hint="Made from the name if empty." error={state.errors?.slug}>
            <Input name="slug" defaultValue={values.slug} maxLength={60} />
          </Field>
          <Field label="Order">
            <Input name="sortOrder" type="number" min={0} max={999} defaultValue={values.sortOrder} />
          </Field>
          <Field label="Description" hint="Shown under the title when visitors pick this category." className="sm:col-span-3">
            <Input name="description" defaultValue={values.description} maxLength={200} />
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : values.id ? "Save category" : "Add category"}
            </Button>
          </div>
        </>
      )}
    </AdminForm>
  );
}
