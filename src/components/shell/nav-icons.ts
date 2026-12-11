import {
  BarChart3, Building2, CalendarClock, ClipboardCheck, FileStack, Gauge, LayoutDashboard, Phone,
  Shuffle, Smartphone, Target, Trophy, Users, UserSquare2, Landmark,
} from "lucide-react";

export const NAV_ICONS = {
  dashboard: LayoutDashboard,
  leads: UserSquare2,
  distribution: Shuffle,
  followups: CalendarClock,
  documents: ClipboardCheck,
  applications: FileStack,
  banks: Landmark,
  employees: Users,
  targets: Target,
  reports: BarChart3,
  mobile: Smartphone,
  today: Gauge,
  calls: Phone,
  performance: Trophy,
  bank: Building2,
} as const;

export type NavIcon = keyof typeof NAV_ICONS;
export type NavItem = { href: string; label: string; icon: NavIcon; badge?: number; exact?: boolean };
export type NavSection = { title?: string; items: NavItem[] };
