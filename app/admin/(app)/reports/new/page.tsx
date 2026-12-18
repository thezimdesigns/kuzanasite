import { requireAreaPage } from "@/lib/permissions";
import { reportCategories } from "@/lib/reports";
import { ReportForm } from "@/components/admin/report-form";
import { AdminPage } from "@/components/admin/ui";

export const metadata = { title: "New report" };

export default async function NewReport() {
  await requireAreaPage("press");
  const categories = await reportCategories();
  return (
    <AdminPage
      title="New report"
      back={{ href: "/admin/reports", label: "Reports" }}
      description="Fill in the details and save. You then get the report's QR code to place in the PDF before uploading it."
    >
      <ReportForm
        categories={categories}
        values={{
          title: "",
          slug: "",
          intro: "",
          summary: "",
          categoryId: "",
          publishedAt: "",
          heldOn: "",
          location: "",
          publishStatus: "DRAFT",
          coverKey: "",
          key: "",
          fileName: "",
        }}
      />
    </AdminPage>
  );
}
