import { db } from "@/lib/db";
import { requireStaff } from "@/lib/permissions";
import { formatDate } from "@/lib/time";
import { pagePath } from "@/lib/legal";
import { AdminPage, RowLink, Table } from "@/components/admin/ui";

export const metadata = { title: "Pages" };

export default async function AdminPages() {
  await requireStaff();
  const pages = await db.page.findMany({ orderBy: { title: "asc" } });
  return (
    <AdminPage
      title="Content pages"
      description={`Plan Your Visit and the legal pages. On the privacy, terms and cookie pages each ## heading becomes a numbered section; text above the first heading is the short version, and a line there such as “Version 1.0. Effective 12 December 2026.” sets the dates in the page header.`}
    >
      <Table>
        <thead>
          <tr>
            <th>Page</th>
            <th>Address</th>
            <th>Updated</th>
          </tr>
        </thead>
        <tbody>
          {pages.map((p) => (
            <tr key={p.id}>
              <td>
                <RowLink href={`/admin/pages/${p.id}`}>{p.title}</RowLink>
              </td>
              <td className="text-xs text-muted">{pagePath(p.slug)}</td>
              <td className="text-xs">{formatDate(p.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </Table>
    </AdminPage>
  );
}
