import { db } from "@/lib/db";
import { accessFlags } from "@/lib/access-core";
import { linkProblem } from "@/lib/share-core";
import { shareEmailReady } from "@/lib/share-links";
import { resendShareLinkAction, revokeShareLink } from "@/app/admin/actions/share-links";
import { ActionButton } from "@/components/admin/admin-form";
import { ShareForm } from "@/components/admin/share-form";
import { Panel } from "@/components/admin/ui";
import { Alert, Badge } from "@/components/ui";

export const EVENT_LABELS = { CODE_SENT: "Code sent", CODE_WRONG: "Wrong code", OPENED: "Opened", FILE: "Downloaded the file", REFUSED: "Refused" } as const;

export const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Harare" });

/**
 * "Private links" for one item: share it with a person, and see each link's opens, warning signs and access log.
 * The log holds a network fingerprint, country and device type only, never an IP address.
 */
export async function SharePanel({
  target,
  targetId,
  back,
  status,
  editable,
}: {
  target: "NEWS" | "DOCUMENT" | "REPORT";
  targetId: string;
  back: string;
  status: string;
  editable: boolean;
}) {
  const links = await db.shareLink.findMany({
    where: { target, targetId },
    orderBy: { createdAt: "desc" },
    include: { access: { orderBy: { at: "desc" }, take: 200 } },
  });
  return (
    <Panel title="Private links" className="mt-6">
      <div className="grid gap-5">
        <p className="max-w-[70ch] text-sm text-muted">
          Send this to a named person before it is public. Only their inbox can open it: every visit asks for a one-time code emailed to them, so a forwarded
          link does not work. Set the status to Private to keep it off the site and lock its PDF away.
        </p>
        {!shareEmailReady() && (
          <Alert tone="orange">Email is not set up on this site, so links can be created but not opened. Set up email in Admin, Email first.</Alert>
        )}
        {status === "PUBLISHED" && (
          <Alert tone="orange">This is already public, so anyone can see it without a link. Private links are for things not published yet.</Alert>
        )}
        {status === "ARCHIVED" && <Alert tone="orange">Archived items can&apos;t be opened through private links. Change the status to share it.</Alert>}
        {editable && <ShareForm target={target} targetId={targetId} back={back} />}

        {links.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {links.map((l) => (
              <ShareLinkRow key={l.id} link={l} back={back} editable={editable} />
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

type LinkWithAccess = Awaited<ReturnType<typeof db.shareLink.findMany<{ include: { access: true } }>>>[number];

export function ShareLinkRow({ link: l, back, editable, title }: { link: LinkWithAccess; back: string; editable: boolean; title?: React.ReactNode }) {
  const problem = linkProblem(l);
  const flags = problem ? [] : accessFlags(l.access);
  const networks = new Set(l.access.filter((a) => a.networkHash && (a.event === "OPENED" || a.event === "FILE")).map((a) => a.networkHash)).size;
  const countries = [...new Set(l.access.map((a) => a.country).filter(Boolean))];
  const facts = [
    `Sent ${when(l.createdAt)}`,
    problem === "revoked" ? "Withdrawn" : problem === "expired" ? "Expired" : `Works until ${when(l.expiresAt)}`,
    `Opened ${l.views} ${l.views === 1 ? "time" : "times"}${l.lastViewedAt ? `, last ${when(l.lastViewedAt)}` : ""}`,
    networks ? `${networks} ${networks === 1 ? "network" : "networks"}` : null,
    countries.length ? countries.join(", ") : null,
  ].filter(Boolean);
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {title}
          <p className="font-semibold text-ink">
            {l.recipientName} <span className="font-normal text-muted">{l.recipientEmail}</span>
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
            {facts.map((f) => (
              <span key={f}>{f}</span>
            ))}
          </p>
          {flags.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {flags.map((f) => (
                <Badge key={f} tone="gold">
                  {f}
                </Badge>
              ))}
            </p>
          )}
        </div>
        <span className="flex flex-wrap items-center gap-2">
          {problem ? (
            <Badge>{problem === "revoked" ? "Withdrawn" : "Expired"}</Badge>
          ) : (
            editable && (
              <>
                <ActionButton
                  action={resendShareLinkAction.bind(null, l.id, back)}
                  variant="ghost"
                  confirm="Email a fresh link? The one sent before stops working."
                >
                  Send again
                </ActionButton>
                <ActionButton
                  action={revokeShareLink.bind(null, l.id, back)}
                  variant="danger"
                  confirm={`Withdraw ${l.recipientName}'s link now? It stops working at once.`}
                >
                  Withdraw
                </ActionButton>
              </>
            )
          )}
        </span>
      </div>
      {l.access.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-semibold text-green-800">Access log ({l.access.length})</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-muted">
                <tr>
                  <th className="py-1 pr-3 font-semibold">When</th>
                  <th className="py-1 pr-3 font-semibold">What</th>
                  <th className="py-1 pr-3 font-semibold">Network</th>
                  <th className="py-1 pr-3 font-semibold">Country</th>
                  <th className="py-1 font-semibold">Device</th>
                </tr>
              </thead>
              <tbody>
                {l.access.slice(0, 50).map((a) => (
                  <tr key={a.id} className="border-t border-line">
                    <td className="py-1 pr-3 whitespace-nowrap tabular-nums">{when(a.at)}</td>
                    <td className="py-1 pr-3">{EVENT_LABELS[a.event]}</td>
                    <td className="py-1 pr-3 font-mono text-[0.7rem] text-muted">{a.networkHash ? a.networkHash.slice(0, 6) : "Unknown"}</td>
                    <td className="py-1 pr-3">{a.country ?? "Unknown"}</td>
                    <td className="py-1">{[a.deviceClass, a.browserFamily].filter(Boolean).join(", ") || "Unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 max-w-[70ch] text-[0.7rem] text-muted">
            No IP addresses are kept. Network is a fingerprint that groups visits from the same network and changes every 30 days. Entries are deleted after 90
            days.
          </p>
        </details>
      )}
    </li>
  );
}
