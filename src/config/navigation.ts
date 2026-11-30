import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  FileStack,
  GraduationCap,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Library,
  type LucideIcon,
  Repeat,
  Settings,
  Shield,
  SlidersHorizontal,
  Sheet,
  UserCheck,
  Users,
  Activity,
  School,
  TrendingUp,
  ListChecks,
  PenLine,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
  /** Roles that can see this group (all roles when omitted). */
  roles?: string[];
}

export const NAVIGATION: NavGroup[] = [
  {
    label: "Learn",
    roles: ["USER"],
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/sheet", label: "Keep-Track Sheet", icon: Sheet },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
      { href: "/attendance", label: "Attendance", icon: CalendarCheck },
      { href: "/homework", label: "Homework", icon: ClipboardList },
      { href: "/books", label: "My Books", icon: BookOpen },
      { href: "/vocabulary", label: "Vocabulary", icon: BookMarked },
      { href: "/practice", label: "Sentence Practice", icon: PenLine },
      { href: "/spaced-repetition", label: "Spaced Repetition", icon: Repeat },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Resources",
    roles: ["USER"],
    items: [
      { href: "/levels", label: "My Levels", icon: GraduationCap },
      { href: "/materials", label: "Materials", icon: Library },
    ],
  },
  {
    label: "Teaching",
    roles: ["TEACHER"],
    items: [
      { href: "/classes", label: "My Classes", icon: School },
      { href: "/teaching/progress", label: "Learner Progress", icon: TrendingUp },
      { href: "/teaching/assignments", label: "Assignments", icon: ListChecks },
      { href: "/teaching/materials", label: "Materials", icon: FileStack },
    ],
  },
  {
    label: "Administration",
    roles: ["ADMIN"],
    items: [
      { href: "/admin", label: "Admin Dashboard", icon: Shield },
      { href: "/admin/levels", label: "English Levels", icon: Layers },
      { href: "/admin/templates", label: "Level Templates", icon: LayoutTemplate },
      { href: "/admin/materials", label: "Learning Materials", icon: FileStack },
      { href: "/classes", label: "Classes", icon: School },
      { href: "/admin/users", label: "User Management", icon: Users },
      { href: "/admin/enrollments", label: "User Enrollments", icon: UserCheck },
      { href: "/admin/progress", label: "Progress Monitoring", icon: Activity },
      { href: "/admin/settings", label: "System Settings", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function navigationFor(role: string): NavGroup[] {
  return NAVIGATION.filter((g) => !g.roles || g.roles.includes(role));
}
