import Link from "next/link";
import { SharePanel } from "@/components/admin/share-panel";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { can, requireStaff } from "@/lib/permissions";
import { reportCategories, reportQr } from "@/lib/reports";
import { toDateInput } from "@/lib/time";
import { deleteReport } from "@/app/admin/actions/reports";
import { ActionButton } from "@/components/admin/admin-form";
import { ReportForm } from "@/components/admin/report-form";
import { ReportQr } from "@/components/admin/report-qr";
import { AdminPage, Panel, ReadOnlyNotice } from "@/components/admin/ui";
import { Alert } from "@/components/ui";

export default async function AdminReport({ params, searchParams }: PageProps<"/admin/reports/[id]">) {
  const user = await requireStaff();
  const editable = can(user, "press");
  const { id } = await params;
  const [r, categories] = await Promise.all([db.report.findUnique({ where: { id } }), reportCategories()]);
  if (!r) notFound();
  const qr = await reportQr(r.code);
  const justCreated = (await searchParams).saved === "1";
  const live = r.publishStatus === "PUBLISHED" || r.publishStatus === "ARCHIVED";

  return (
    <AdminPage
      title={r.title}
      back={{ href: "/admin/reports", label: "Reports" }}
      actions={
        <Link
          href={`/reports/${r.slug}${r.publishStatus === "PUBLISHED" ? "" : "?preview=1"}`}
          target="_blank"
          className="inline-flex items-center gap-1 text-sm font-semibold text-green-800 underline"
        >
          {live ? "View public page" : "Preview"} <ExternalLink className="size-3.5" />
        </Link>
      }
    >
      {!editable && <ReadOnlyNotice />}
      {justCreated && !r.key && (
        <div className="mb-4">
          <Alert>Saved. Download the QR code below, place it in the PDF, then upload the finished PDF and publish.</Alert>
        </div>
      )}
      <Panel title="QR code for the download" className="mb-6">
        <ReportQr {...qr} fileBase={r.slug} />
        <p className="mt-4 max-w-[70ch] text-sm text-muted">
          This link never changes, even if you rename the report or replace the PDF.{" "}
          {r.key && live ? "It downloads the PDF." : "Until the report is published with its PDF, it opens the reports page."}
          {r.downloads > 0 && ` Downloaded ${r.downloads} ${r.downloads === 1 ? "time" : "times"} so far.`}
        </p>
      </Panel>
      <ReportForm
        readOnly={!editable}
        categories={categories}
        values={{
          id: r.id,
          title: r.title,
          slug: r.slug,
          intro: r.intro,
          summary: r.summary,
          categoryId: r.categoryId ?? "",
          publishedAt: toDateInput(r.publishedAt),
          heldOn: toDateInput(r.heldOn),
          location: r.location ?? "",
          publishStatus: r.publishStatus,
          coverKey: r.coverKey ?? "",
          key: r.key ?? "",
          fileName: r.fileName ?? "",
        }}
      />
      <SharePanel target="REPORT" targetId={r.id} back={`/admin/reports/${r.id}`} status={r.publishStatus} editable={editable} />
      {editable && (
        <div className="mt-8">
          <ActionButton
            action={deleteReport.bind(null, r.id)}
            variant="danger"
            confirm="Delete this report and its files? Its QR code will then open the reports page."
          >
            Delete report
          </ActionButton>
        </div>
      )}
    </AdminPage>
  );
}
