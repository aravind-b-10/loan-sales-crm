import "server-only";
import { db } from "@/server/db";
import { istDayRange } from "@/server/time";

export async function adminNavCounts() {
  const now = new Date();
  const [docsToReview, overdueFollowUps, unassignedLeads] = await Promise.all([
    db.document.count({ where: { status: "UPLOADED" } }),
    db.followUp.count({ where: { status: "PENDING", dueAt: { lt: now } } }),
    db.lead.count({ where: { status: "NEW" } }),
  ]);
  return { docsToReview, overdueFollowUps, unassignedLeads };
}

export async function staffNavCounts(userId: string) {
  const now = new Date();
  const { end } = istDayRange();
  const [overdueFollowUps, dueToday, rejectedDocs] = await Promise.all([
    db.followUp.count({ where: { userId, status: "PENDING", dueAt: { lt: now } } }),
    db.followUp.count({ where: { userId, status: "PENDING", dueAt: { gte: now, lt: end } } }),
    db.document.count({ where: { status: "REJECTED", lead: { assignedToId: userId } } }),
  ]);
  return { overdueFollowUps, dueToday, rejectedDocs };
}
