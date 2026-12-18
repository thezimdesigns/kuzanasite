import {
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Cookie,
  FolderOpen,
  Globe,
  Handshake,
  History,
  House,
  Images,
  LogIn,
  Map as MapIcon,
  MapPinned,
  Mail,
  MessageSquare,
  Mic2,
  Newspaper,
  PenLine,
  Presentation,
  Radio,
  Route,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  UserPlus,
  Video,
  type LucideIcon,
  FileChartColumn,
} from "lucide-react";

/**
 * One icon per page, so a link looks the same in the top bar, the Explore
 * menu, the phone drawer, the bottom bar and the footer. Safe for client code.
 */
const BY_PATH: Record<string, LucideIcon> = {
  "/": House,
  "/live": Radio,
  "/programme/today": CalendarClock,
  "/programme": CalendarDays,
  "/events": CalendarRange,
  "/conferences": Presentation,
  "/speakers": Mic2,
  "/venues": Building2,
  "/map": MapPinned,
  "/floor-plan": MapIcon,
  "/plan-your-visit": Route,
  "/feedback": MessageSquare,
  "/exhibitors": Store,
  "/news": Newspaper,
  "/stats": BarChart3,
  "/gallery": Images,
  "/videos": Video,
  "/media/coverage": Globe,
  "/media": FolderOpen,
  "/reports": FileChartColumn,
  "/partners": Handshake,
  "/credits": Award,
  "/archive": History,
  "/register": UserPlus,
  "/stories/share": PenLine,
  "/stories": BookOpen,
  "/series": BookOpen,
  "/take-part": Sparkles,
  "/portal": LogIn,
  "/save-the-date.ics": CalendarPlus,
  "/contact": Mail,
  "/search": Search,
  "/legal/privacy": ShieldCheck,
  "/legal/terms": ScrollText,
  "/legal/cookies": Cookie,
};

/** The icon for a site link: an exact match, else the closest parent section. Null for outside links. */
export function navIcon(href: string): LucideIcon | null {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (BY_PATH[path]) return BY_PATH[path];
  if (!path.startsWith("/") || path === "/") return null;
  const parent = Object.keys(BY_PATH)
    .filter((p) => p !== "/" && path.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];
  return parent ? BY_PATH[parent] : null;
}
