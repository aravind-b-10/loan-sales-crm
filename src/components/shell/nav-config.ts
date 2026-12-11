import type { NavSection } from "./nav-icons";

export function adminNav(counts: { docsToReview: number; overdueFollowUps: number; unassignedLeads: number }): NavSection[] {
  return [
    { items: [{ href: "/admin", label: "Dashboard", icon: "dashboard", exact: true }] },
    {
      title: "Sales",
      items: [
        { href: "/admin/leads", label: "Leads", icon: "leads" },
        { href: "/admin/distribution", label: "Distribution", icon: "distribution", badge: counts.unassignedLeads },
        { href: "/admin/follow-ups", label: "Customers & follow-ups", icon: "followups", badge: counts.overdueFollowUps },
      ],
    },
    {
      title: "Loans",
      items: [
        { href: "/admin/documents", label: "Document queue", icon: "documents", badge: counts.docsToReview },
        { href: "/admin/applications", label: "Applications", icon: "applications" },
        { href: "/admin/banks", label: "Banks & schemes", icon: "banks" },
      ],
    },
    {
      title: "Team",
      items: [
        { href: "/admin/employees", label: "Employees", icon: "employees" },
        { href: "/admin/targets", label: "Targets & performance", icon: "targets" },
        { href: "/admin/reports", label: "Reports", icon: "reports" },
      ],
    },
  ];
}

export function staffNav(counts: { overdueFollowUps: number; dueToday: number; rejectedDocs: number }): NavSection[] {
  return [
    { items: [{ href: "/staff", label: "Today", icon: "today", exact: true }] },
    {
      title: "Calling",
      items: [
        { href: "/staff/leads", label: "My leads", icon: "leads" },
        { href: "/staff/follow-ups", label: "Follow-ups", icon: "followups", badge: counts.overdueFollowUps + counts.dueToday },
      ],
    },
    {
      title: "Loans",
      items: [
        { href: "/staff/documents", label: "Documents", icon: "documents", badge: counts.rejectedDocs },
        { href: "/staff/applications", label: "Applications", icon: "applications" },
      ],
    },
    { title: "Me", items: [{ href: "/staff/performance", label: "My performance", icon: "performance" }] },
  ];
}
