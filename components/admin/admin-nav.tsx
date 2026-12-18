"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ADMIN_NAV_COOKIE } from "@/components/admin/nav-cookie";
import {
  Award,
  BookOpen,
  Library,
  BarChart3,
  Building2,
  CalendarRange,
  Camera,
  CalendarDays,
  ExternalLink,
  FileText,
  Globe,
  Handshake,
  Images,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Megaphone,
  MessageCircleQuestion,
  Menu,
  MessageSquare,
  Mic2,
  Newspaper,
  PanelBottom,
  Palette,
  QrCode,
  Rss,
  Send,
  Shield,
  Star,
  Store,
  Users,
  Video,
  X,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Contact,
  FileChartColumn,
  LockKeyhole,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/components/ui";

const ICONS = {
  dashboard: LayoutDashboard,
  editions: CalendarRange,
  capture: Camera,
  events: CalendarDays,
  announcements: Megaphone,
  exhibitors: Store,
  enquiries: Inbox,
  speakers: Mic2,
  venues: Building2,
  galleries: Images,
  videos: Video,
  documents: Newspaper,
  reports: FileChartColumn,
  privateLinks: LockKeyhole,
  feedback: MessageSquare,
  visitors: Users,
  messages: Send,
  partners: Handshake,
  pages: FileText,
  news: Rss,
  stories: BookOpen,
  series: Library,
  coverage: Globe,
  stats: BarChart3,
  qa: MessageCircleQuestion,
  floorplans: MapIcon,
  credits: Award,
  branding: Palette,
  footer: PanelBottom,
  menu: ListChecks,
  ratings: Star,
  qr: QrCode,
  users: Shield,
  email: Mail,
  contact: Contact,
};

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  editable?: boolean;
  highlight?: boolean;
  hidden?: boolean;
};

/** Sidebar sections, in order. Items not listed fall into the last one. */
const GROUPS: { title: string; hrefs: string[] }[] = [
  { title: "Overview", hrefs: ["/admin", "/admin/capture"] },
  { title: "Programme", hrefs: ["/admin/events", "/admin/announcements", "/admin/speakers", "/admin/venues", "/admin/qa"] },
  { title: "Exhibitors", hrefs: ["/admin/exhibitors", "/admin/enquiries", "/admin/floor-plans"] },
  {
    title: "Stories & media",
    hrefs: [
      "/admin/news",
      "/admin/stories",
      "/admin/series",
      "/admin/coverage",
      "/admin/stats",
      "/admin/galleries",
      "/admin/videos",
      "/admin/documents",
      "/admin/reports",
      "/admin/private-links",
    ],
  },
  { title: "Audience", hrefs: ["/admin/feedback", "/admin/contact", "/admin/ratings", "/admin/visitors", "/admin/messages"] },
  { title: "Website", hrefs: [] },
];

function grouped(items: NavItem[]) {
  const known = new Set(GROUPS.flatMap((g) => g.hrefs));
  return GROUPS.map((g, i) => ({
    title: g.title,
    items: i === GROUPS.length - 1 ? items.filter((it) => !known.has(it.href)) : g.hrefs.flatMap((h) => items.filter((it) => it.href === h)),
  })).filter((g) => g.items.length);
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function AdminNav({
  items,
  user,
  collapsed: initialCollapsed = false,
}: {
  items: NavItem[];
  user: { name: string; role: string };
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const groups = grouped(items);

  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${ADMIN_NAV_COOKIE}=${next ? "collapsed" : "open"}; path=/admin; max-age=31536000; samesite=lax`;
    // The page grid reads the cookie, so refresh to let the content take the room.
    router.refresh();
  }

  async function signOut() {
    await authClient.signOut();
    router.replace("/admin/login");
    router.refresh();
  }

  // In the rail, labels hide until the panel opens on hover or keyboard focus.
  const fade = collapsed ? "lg:opacity-0 lg:group-hover/nav:opacity-100 lg:group-focus-within/nav:opacity-100 motion-safe:transition-opacity" : "";

  const links = (rail: boolean) => (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.title}>
          <p className={cn("mb-1 flex h-5 items-center px-3 text-[0.68rem] font-bold tracking-wide whitespace-nowrap text-white/45 uppercase", rail && fade)}>
            {g.title}
          </p>
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const Icon = ICONS[item.icon];
              const on = active(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    title={rail && collapsed ? item.label : undefined}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap",
                      on ? "bg-white/15 text-white" : "text-white/80 hover:bg-white/10 hover:text-white",
                      item.highlight && !on && "text-gold-light",
                    )}
                  >
                    <Icon className="size-[1.1rem] shrink-0" aria-hidden />
                    <span className={cn("flex min-w-0 flex-1 items-center", rail && fade)}>
                      <span className="truncate">{item.label}</span>
                      {item.editable === false && <span className="ml-auto pl-2 text-[0.65rem] font-normal text-white/50">view</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  const footer = (rail: boolean) => (
    <div className="space-y-1 border-t border-white/10 pt-3 text-sm">
      <div className="flex items-center gap-3 px-2 py-1 text-white">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/15 text-xs font-bold" aria-hidden>
          {initials(user.name)}
        </span>
        <span className={cn("min-w-0 whitespace-nowrap", rail && fade)}>
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-xs text-white/60">{user.role}</span>
        </span>
      </div>
      <Link
        href="/"
        target="_blank"
        title={rail && collapsed ? "View site" : undefined}
        className="flex items-center gap-3 rounded-lg px-3 py-2 whitespace-nowrap text-white/80 hover:bg-white/10 hover:text-white"
      >
        <ExternalLink className="size-[1.1rem] shrink-0" aria-hidden />
        <span className={cn(rail && fade)}>View site</span>
      </Link>
      <button
        type="button"
        onClick={signOut}
        title={rail && collapsed ? "Sign out" : undefined}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 whitespace-nowrap text-white/80 hover:bg-white/10 hover:text-white"
      >
        <LogOut className="size-[1.1rem] shrink-0" aria-hidden />
        <span className={cn(rail && fade)}>Sign out</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between bg-green-950 px-4 text-white lg:hidden">
        <Link href="/admin" className="font-heading font-extrabold">
          KUZANA Admin
        </Link>
        <div className="flex items-center gap-1">
          <Link href="/admin/capture" className="rounded-full bg-orange px-3 py-1.5 text-sm font-bold">
            Capture
          </Link>
          <button type="button" onClick={() => setOpenOn(open ? null : pathname)} className="p-2" aria-label="Menu" aria-expanded={open}>
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto bg-green-950 p-3 lg:hidden">
          {links(false)}
          <div className="mt-4">{footer(false)}</div>
        </div>
      )}

      {/* Desktop sidebar: full width, or an icon rail that opens over the page on hover or focus. */}
      <aside className={cn("sticky top-0 z-30 hidden h-dvh lg:block", collapsed ? "w-[4.5rem]" : "w-60")} aria-label="Admin">
        <div
          className={cn(
            "group/nav absolute inset-y-0 left-0 flex flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-green-950 p-3 [scrollbar-color:rgb(255_255_255/0.2)_transparent] [scrollbar-width:thin]",
            collapsed
              ? "w-[4.5rem] hover:w-60 hover:shadow-[8px_0_32px_-8px_rgb(10_40_25/0.45)] focus-within:w-60 focus-within:shadow-[8px_0_32px_-8px_rgb(10_40_25/0.45)] motion-safe:transition-[width,box-shadow] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.16,1,0.3,1)]"
              : "w-60",
          )}
        >
          <div className="mb-4 flex items-center gap-2">
            <Link href="/admin" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-white">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-orange font-heading text-lg font-extrabold" aria-hidden>
                K
              </span>
              <span className={cn("truncate font-heading text-base font-extrabold whitespace-nowrap", fade)}>KUZANA Admin</span>
            </Link>
            <button
              type="button"
              onClick={toggle}
              aria-pressed={collapsed}
              aria-label={collapsed ? "Keep the menu open" : "Collapse the menu to icons"}
              title={collapsed ? "Keep the menu open" : "Collapse the menu"}
              className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white", fade)}
            >
              {collapsed ? <PanelLeftOpen className="size-[1.1rem]" aria-hidden /> : <PanelLeftClose className="size-[1.1rem]" aria-hidden />}
            </button>
          </div>
          <nav className="flex-1">{links(true)}</nav>
          <div className="mt-4">{footer(true)}</div>
        </div>
      </aside>
    </>
  );
}
