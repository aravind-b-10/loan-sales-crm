/**
 * Demo seed — safe to re-run.
 *  • Users, banks and schemes are upserted (passwords reset to the demo values).
 *  • Everything generated for seed leads (source = "SEED_*") is deleted and rebuilt relative to *today*,
 *    so dashboards always have fresh data. Leads you created or imported yourself are left untouched.
 *  • Lead statuses are produced by the same state machine the app uses, so every seeded transition is valid.
 */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient, type Prisma, type User, type LoanScheme, type DocumentType, type LoanType, type ApplicationStatus } from "@prisma/client";
import { addDaysKey, istDateKey, istDateValue, istRangeFromKey } from "../src/server/time";
import { leadStatusPathForCall, type CallOutcome, type Disposition, type LeadStatus } from "../src/server/workflow/lead";

const db = new PrismaClient();
const NOW = new Date();
const TODAY = istDateKey(NOW);
const DAYS = 30;
const SEED_DOC_KEY = "seed/sample-document.pdf";

// ── Deterministic RNG (same data on every run) ──────────────────────
let rngState = 20261210;
function rand() {
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!;
function weighted<T>(items: ReadonlyArray<readonly [T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) if ((r -= w) <= 0) return v;
  return items[items.length - 1]![0];
}

// ── Reference data ──────────────────────────────────────────────────
const FIRST = ["Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Krishna", "Ishaan", "Rohan", "Ananya", "Diya", "Aadhya", "Saanvi", "Pari", "Anika", "Navya", "Kavya", "Riya", "Meera", "Rahul", "Priya", "Sneha", "Vikram", "Neha", "Karthik", "Lakshmi", "Suresh", "Divya", "Manoj", "Pooja", "Arun", "Deepa", "Rajesh", "Swati", "Nikhil", "Farhan", "Zoya", "Harpreet", "Gurpreet", "Joseph", "Mary", "Imran", "Ayesha", "Tanvi", "Siddharth", "Varun", "Shreya", "Gaurav", "Nisha"];
const LAST = ["Sharma", "Verma", "Iyer", "Nair", "Reddy", "Patel", "Shah", "Mehta", "Gupta", "Singh", "Kumar", "Rao", "Menon", "Pillai", "Joshi", "Kulkarni", "Deshpande", "Banerjee", "Chatterjee", "Das", "Khan", "Fernandes", "D'Souza", "Agarwal", "Jain", "Malhotra", "Kapoor", "Bhat", "Hegde", "Naidu", "Gill", "Sandhu", "Thomas", "Mishra", "Pandey"];
const CITIES = ["Mumbai", "Pune", "Bengaluru", "Hyderabad", "Chennai", "Delhi", "Ahmedabad", "Jaipur", "Kochi", "Lucknow", "Indore", "Nagpur", "Coimbatore", "Surat", "Chandigarh", "Kolkata", "Mysuru", "Nashik"];
const SOURCES = ["SEED_WEBSITE", "SEED_FACEBOOK", "SEED_REFERRAL", "SEED_PARTNER", "SEED_WALKIN"];

const DOCS_BY_TYPE: Record<LoanType, DocumentType[]> = {
  PERSONAL: ["PAN_CARD", "AADHAAR_CARD", "SALARY_SLIP", "BANK_STATEMENT"],
  HOME: ["PAN_CARD", "AADHAAR_CARD", "PHOTO", "SALARY_SLIP", "BANK_STATEMENT", "PROPERTY_PAPERS"],
  BUSINESS: ["PAN_CARD", "AADHAAR_CARD", "BUSINESS_PROOF", "ITR", "BANK_STATEMENT"],
  VEHICLE: ["PAN_CARD", "AADHAAR_CARD", "SALARY_SLIP", "VEHICLE_QUOTATION"],
  LAP: ["PAN_CARD", "AADHAAR_CARD", "PROPERTY_PAPERS", "ITR", "BANK_STATEMENT"],
  GOLD: ["PAN_CARD", "AADHAAR_CARD", "PHOTO"],
  EDUCATION: ["PAN_CARD", "AADHAAR_CARD", "ADDRESS_PROOF", "BANK_STATEMENT"],
};

const BANKS = [
  { code: "BPB", name: "Bharat Prime Bank", contactName: "Anil Kapoor", contactPhone: "9820011001" },
  { code: "SCB", name: "Sahyadri Commercial Bank", contactName: "Meena Joshi", contactPhone: "9820011002" },
  { code: "CUB", name: "Coastal Union Bank", contactName: "Ravi Menon", contactPhone: "9820011003" },
  { code: "DCB", name: "Deccan Capital Bank", contactName: "Sunita Rao", contactPhone: "9820011004" },
  { code: "NFB", name: "Northstar Finance Bank", contactName: "Harjeet Gill", contactPhone: "9820011005" },
];

const SCHEMES: Array<{ bank: string; name: string; loanType: LoanType; rate: [number, number]; amount: [number, number]; tenure: [number, number]; fee: number }> = [
  { bank: "BPB", name: "Prime Personal Loan", loanType: "PERSONAL", rate: [10.5, 16], amount: [50_000, 2_500_000], tenure: [12, 60], fee: 1.5 },
  { bank: "BPB", name: "Prime Home Advantage", loanType: "HOME", rate: [8.4, 9.6], amount: [1_000_000, 50_000_000], tenure: [60, 360], fee: 0.5 },
  { bank: "SCB", name: "Sahyadri Business Growth", loanType: "BUSINESS", rate: [12, 18], amount: [200_000, 7_500_000], tenure: [12, 84], fee: 2 },
  { bank: "SCB", name: "Sahyadri Drive Car Loan", loanType: "VEHICLE", rate: [8.9, 11.5], amount: [100_000, 3_000_000], tenure: [12, 84], fee: 1 },
  { bank: "CUB", name: "Coastal Salary Plus", loanType: "PERSONAL", rate: [10.99, 15.5], amount: [30_000, 1_500_000], tenure: [6, 48], fee: 1.25 },
  { bank: "CUB", name: "Coastal Property Power", loanType: "LAP", rate: [9.25, 11.75], amount: [500_000, 30_000_000], tenure: [36, 180], fee: 1 },
  { bank: "DCB", name: "Deccan Home Saver", loanType: "HOME", rate: [8.35, 9.9], amount: [800_000, 40_000_000], tenure: [60, 300], fee: 0.35 },
  { bank: "DCB", name: "Deccan Gold Express", loanType: "GOLD", rate: [9, 12.5], amount: [10_000, 2_000_000], tenure: [3, 24], fee: 0.5 },
  { bank: "NFB", name: "Northstar MSME Booster", loanType: "BUSINESS", rate: [11.5, 17.5], amount: [300_000, 10_000_000], tenure: [12, 72], fee: 1.75 },
  { bank: "NFB", name: "Northstar Edu Future", loanType: "EDUCATION", rate: [9.5, 12], amount: [100_000, 4_000_000], tenure: [24, 120], fee: 0.75 },
];

// A tiny valid one-page PDF used as the file behind every seeded document.
function samplePdf(): Uint8Array {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const text = "BT /F1 22 Tf 72 760 Td (LoanDesk CRM - sample document) Tj 0 -32 Td /F1 12 Tf (Demo file generated by the seed script. Not a real customer document.) Tj ET";
  objs[3] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

async function uploadSampleDocument() {
  const bytes = samplePdf();
  const mode = process.env.STORAGE_DRIVER ?? (process.env.SUPABASE_URL ? "supabase" : "local");
  if (mode === "supabase") {
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const bucket = process.env.SUPABASE_BUCKET ?? "loan-documents";
    const { data } = await sb.storage.getBucket(bucket);
    if (!data) {
      const { error } = await sb.storage.createBucket(bucket, { public: false, fileSizeLimit: 4 * 1024 * 1024, allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"] });
      if (error && !/already exists/i.test(error.message)) throw error;
    }
    const { error } = await sb.storage.from(bucket).upload(SEED_DOC_KEY, bytes, { contentType: "application/pdf", upsert: true });
    if (error) throw error;
  } else {
    const file = path.join(process.cwd(), ".uploads", SEED_DOC_KEY);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  return bytes.length;
}

/** Random instant on IST day `key` between hh:mm ranges (minutes after midnight). */
function atIst(key: string, minMinute: number, maxMinute: number) {
  const { start } = istRangeFromKey(key);
  return new Date(start.getTime() + int(minMinute, maxMinute) * 60_000 + int(0, 59) * 1000);
}

async function chunked<T>(rows: T[], size: number, fn: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

async function main() {
  console.log(`Seeding for IST day ${TODAY}…`);

  // ── Users ──
  const [adminHash, staffHash] = await Promise.all([bcrypt.hash("Admin@123", 10), bcrypt.hash("Staff@123", 10)]);
  const admin = await db.user.upsert({
    where: { email: "admin@demo.com" },
    update: { passwordHash: adminHash, isActive: true, role: "ADMIN", name: "Asha Admin" },
    create: { email: "admin@demo.com", name: "Asha Admin", phone: "9800000000", role: "ADMIN", passwordHash: adminHash },
  });
  const staff: User[] = [];
  for (let i = 1; i <= 20; i++) {
    const name = `${FIRST[(i * 7) % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`;
    staff.push(
      await db.user.upsert({
        where: { email: `staff${i}@demo.com` },
        update: { passwordHash: staffHash, isActive: true, role: "STAFF", defaultDailyTarget: 100 },
        create: { email: `staff${i}@demo.com`, name, phone: `98${String(10000000 + i * 1111).slice(0, 8)}`, role: "STAFF", passwordHash: staffHash },
      }),
    );
  }

  // ── Banks & schemes ──
  const bankByCode = new Map<string, string>();
  for (const b of BANKS) {
    const bank = await db.bank.upsert({
      where: { code: b.code },
      update: { name: b.name, isActive: true },
      create: { ...b, contactEmail: `loans@${b.code.toLowerCase()}.example.com` },
    });
    bankByCode.set(b.code, bank.id);
  }
  const schemes: LoanScheme[] = [];
  for (const s of SCHEMES) {
    const bankId = bankByCode.get(s.bank)!;
    const data = {
      loanType: s.loanType, interestRateMin: s.rate[0], interestRateMax: s.rate[1], minAmount: s.amount[0], maxAmount: s.amount[1],
      minTenureMonths: s.tenure[0], maxTenureMonths: s.tenure[1], processingFeePct: s.fee, requiredDocuments: DOCS_BY_TYPE[s.loanType], isActive: true,
    };
    schemes.push(await db.loanScheme.upsert({ where: { bankId_name: { bankId, name: s.name } }, update: data, create: { bankId, name: s.name, ...data } }));
  }

  // ── Wipe previous seed-generated data (cascades to calls, follow-ups, docs, applications, history) ──
  const oldSeedLeads = await db.lead.findMany({ where: { source: { startsWith: "SEED_" } }, select: { id: true } });
  await chunked(oldSeedLeads.map((l) => l.id), 5000, (ids) => db.auditLog.deleteMany({ where: { entityId: { in: ids } } }));
  await db.auditLog.deleteMany({ where: { metadata: { path: ["seed"], equals: true } } });
  await db.lead.deleteMany({ where: { source: { startsWith: "SEED_" } } });
  await db.dailyTarget.deleteMany({ where: { userId: { in: staff.map((s) => s.id) } } });

  const sampleSize = await uploadSampleDocument();

  // ── Leads ──
  type SimLead = {
    id: string; name: string; phone: string; city: string; loanType: LoanType; loanAmount: number; monthlyIncome: number;
    employmentType: "SALARIED" | "SELF_EMPLOYED" | "BUSINESS_OWNER" | "PROFESSIONAL"; source: string; email: string | null;
    createdAt: Date; status: LeadStatus; assignedToId: string | null; assignedAt: Date | null;
    lastCalledAt: Date | null; lastOutcome: CallOutcome | null; callCount: number; interestedSince: string | null;
    callsOn?: { day: string; n: number };
  };
  const existingPhones = new Set((await db.lead.findMany({ select: { phone: true } })).map((l) => l.phone));
  const leads: SimLead[] = [];
  const TOTAL_LEADS = 3000;
  while (leads.length < TOTAL_LEADS) {
    const phone = `${pick(["9", "8", "7", "6"])}${String(int(0, 999_999_999)).padStart(9, "0")}`;
    if (existingPhones.has(phone)) continue;
    existingPhones.add(phone);
    const first = pick(FIRST), last = pick(LAST);
    const loanType = weighted<LoanType>([["PERSONAL", 34], ["HOME", 18], ["BUSINESS", 17], ["VEHICLE", 12], ["LAP", 10], ["GOLD", 5], ["EDUCATION", 4]]);
    const amount = { PERSONAL: [1, 15], HOME: [20, 150], BUSINESS: [5, 60], VEHICLE: [3, 20], LAP: [15, 120], GOLD: [1, 8], EDUCATION: [3, 30] }[loanType];
    leads.push({
      id: randomUUID(), name: `${first} ${last}`, phone, city: pick(CITIES), loanType,
      loanAmount: int(amount[0]!, amount[1]!) * 100_000, monthlyIncome: int(25, 300) * 1000,
      employmentType: loanType === "BUSINESS" || loanType === "LAP" ? pick(["SELF_EMPLOYED", "BUSINESS_OWNER"] as const) : weighted([["SALARIED", 75], ["PROFESSIONAL", 15], ["SELF_EMPLOYED", 10]] as const),
      source: pick(SOURCES), email: rand() < 0.6 ? `${first}.${last}${int(1, 99)}@example.com`.toLowerCase().replace(/'/g, "") : null,
      createdAt: NOW, status: "NEW", assignedToId: null, assignedAt: null, lastCalledAt: null, lastOutcome: null, callCount: 0, interestedSince: null,
    });
  }

  // Lead intake per day: ~85 assigned each morning; 420 left NEW (today/yesterday imports, waiting for distribution).
  const UNASSIGNED = 420;
  const toAssign = leads.slice(0, TOTAL_LEADS - UNASSIGNED);
  const unassigned = leads.slice(TOTAL_LEADS - UNASSIGNED);
  unassigned.forEach((l, i) => { l.createdAt = atIst(i % 2 ? TODAY : addDaysKey(TODAY, -1), 7 * 60, i % 2 ? 9 * 60 : 20 * 60); });

  const dayKeys = Array.from({ length: DAYS }, (_, i) => addDaysKey(TODAY, i - (DAYS - 1)));
  const perDay = Math.ceil(toAssign.length / DAYS);

  const assignments: Prisma.LeadAssignmentCreateManyInput[] = [];
  const calls: Prisma.CallLogCreateManyInput[] = [];
  const followUps: Array<Prisma.FollowUpCreateManyInput & { id: string }> = [];
  const auditRows: Prisma.AuditLogCreateManyInput[] = [];
  const openFollowUpByLead = new Map<string, number>(); // lead → index into followUps
  const conversions: Array<{ lead: SimLead; day: string }> = [];
  const byStaff = new Map<string, SimLead[]>(staff.map((s) => [s.id, []]));

  const nowMinuteIst = Math.floor(((NOW.getTime() - istRangeFromKey(TODAY).start.getTime()) / 60_000));

  dayKeys.forEach((day, dayIdx) => {
    const isToday = day === TODAY;
    const batch = toAssign.slice(dayIdx * perDay, (dayIdx + 1) * perDay);
    batch.forEach((lead, i) => {
      const owner = staff[(i + dayIdx) % staff.length]!;
      lead.createdAt = atIst(addDaysKey(day, -1), 10 * 60, 22 * 60);
      lead.assignedAt = atIst(day, 8 * 60 + 30, 9 * 60 + 15);
      if (isToday && lead.assignedAt > NOW) lead.assignedAt = new Date(NOW.getTime() - 60_000);
      lead.assignedToId = owner.id;
      lead.status = "ASSIGNED";
      assignments.push({ id: randomUUID(), leadId: lead.id, assignedToId: owner.id, assignedById: admin.id, method: "AUTO", createdAt: lead.assignedAt });
      auditRows.push({ id: randomUUID(), userId: admin.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: "NEW", toValue: "ASSIGNED", createdAt: lead.assignedAt, metadata: { seed: true } });
      byStaff.get(owner.id)!.push(lead);
    });

    // Interested leads from earlier days convert into applications (created the next working day).
    if (day !== TODAY) for (const l of toAssign) {
      if (l.status === "INTERESTED" && l.interestedSince && l.interestedSince < day && rand() < 0.45) {
        l.status = "CONVERTED";
        conversions.push({ lead: l, day });
      }
    }

    // Sundays are lighter; today only up to "now".
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    for (const s of staff) {
      const mine = byStaff.get(s.id)!;
      let n = weekday === 0 ? int(10, 30) : int(62, 104);
      let windowStart = 9 * 60 + 30, windowEnd = 18 * 60 + 45;
      if (isToday) {
        const cap = Math.max(nowMinuteIst - 5, 30);
        if (cap < windowStart) { windowStart = Math.max(0, cap - 120); }
        windowEnd = Math.min(windowEnd, cap);
        const fraction = Math.min(1, Math.max(0.25, (windowEnd - 9 * 60 - 30) / (9 * 60 + 15)));
        n = Math.round(n * fraction);
      }
      const times = Array.from({ length: n }, () => atIst(day, windowStart, Math.max(windowStart, windowEnd))).sort((a, b) => +a - +b);
      for (const calledAt of times) {
        // Prefer due follow-ups, then fresh leads, then retries.
        const workable = mine.filter((l) => l.assignedAt! <= calledAt && ["ASSIGNED", "CONTACTED", "FOLLOW_UP", "INTERESTED"].includes(l.status) && (!l.lastCalledAt || calledAt.getTime() - l.lastCalledAt.getTime() > 30 * 60_000) && (l.callsOn?.day !== day || l.callsOn.n < 5));
        if (workable.length === 0) break;
        const fresh = workable.filter((l) => l.status === "ASSIGNED");
        const due = workable.filter((l) => {
          const fi = openFollowUpByLead.get(l.id);
          return fi !== undefined && (followUps[fi]!.dueAt as Date) <= calledAt;
        });
        const lead = due.length && rand() < 0.6 ? pick(due) : fresh.length && rand() < 0.75 ? pick(fresh) : pick(workable);

        let outcome = weighted<CallOutcome>([["CONNECTED", 30], ["NO_ANSWER", 30], ["BUSY", 13], ["SWITCHED_OFF", 10], ["WRONG_NUMBER", 2], ["CALLBACK", 15]]);
        if (lead.status === "INTERESTED" && outcome === "WRONG_NUMBER") outcome = "NO_ANSWER";
        let disposition: Disposition | null = null;
        if (outcome === "CONNECTED") {
          disposition = lead.status === "INTERESTED" ? weighted<Disposition>([["INTERESTED", 70], ["FOLLOW_UP", 25], ["NOT_INTERESTED", 5]])
            : weighted<Disposition>([["INTERESTED", 30], ["NOT_INTERESTED", 30], ["FOLLOW_UP", 40]]);
        }
        const wantsFollowUp = outcome === "CALLBACK" || disposition === "FOLLOW_UP" || (["NO_ANSWER", "BUSY", "SWITCHED_OFF"].includes(outcome) && rand() < 0.3);
        let path: LeadStatus[];
        try {
          path = leadStatusPathForCall(lead.status, { outcome, disposition, hasFollowUp: wantsFollowUp });
        } catch {
          continue;
        }
        const remarks = {
          CONNECTED: disposition === "INTERESTED" ? pick(["Keen, asked for best rate", "Interested — will share docs on WhatsApp", "Wants EMI comparison", "Interested, spouse co-applicant"]) : disposition === "NOT_INTERESTED" ? pick(["Already has a loan", "Rate too high", "Not looking now", "Got loan elsewhere"]) : pick(["Asked to call later in the week", "Comparing offers, call back", "Busy at work, wants callback"]),
          NO_ANSWER: "Rang out", BUSY: "Line busy", SWITCHED_OFF: "Phone switched off", WRONG_NUMBER: "Number does not belong to customer",
          CALLBACK: pick(["Asked for callback tomorrow", "In a meeting, call after 5pm", "Call back on Monday"]),
        }[outcome];
        calls.push({ id: randomUUID(), leadId: lead.id, userId: s.id, outcome, remarks, durationSec: outcome === "CONNECTED" ? int(45, 540) : outcome === "CALLBACK" ? int(15, 90) : 0, calledAt });
        lead.callCount++;
        lead.callsOn = lead.callsOn?.day === day ? { day, n: lead.callsOn.n + 1 } : { day, n: 1 };
        lead.lastCalledAt = calledAt;
        lead.lastOutcome = outcome;

        // Previous open follow-up is completed by this call.
        const fi = openFollowUpByLead.get(lead.id);
        if (fi !== undefined) {
          followUps[fi]!.status = "DONE";
          followUps[fi]!.completedAt = calledAt;
          openFollowUpByLead.delete(lead.id);
        }
        let prev = lead.status;
        for (const next of path) {
          auditRows.push({ id: randomUUID(), userId: s.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: prev, toValue: next, createdAt: calledAt, metadata: { seed: true, outcome } });
          prev = next;
        }
        lead.status = prev;
        if (lead.status === "INTERESTED" && !lead.interestedSince) lead.interestedSince = day;
        if (wantsFollowUp && lead.status !== "CLOSED") {
          const dueKey = addDaysKey(day, weighted([[0, 2], [1, 5], [2, 3], [3, 2]] as const));
          const dueAt = atIst(dueKey, 10 * 60, 18 * 60);
          followUps.push({ id: randomUUID(), leadId: lead.id, userId: s.id, dueAt: dueAt > calledAt ? dueAt : new Date(calledAt.getTime() + 2 * 3600_000), note: remarks, status: "PENDING", createdAt: calledAt });
          openFollowUpByLead.set(lead.id, followUps.length - 1);
        }
      }
    }
  });

  // Make sure every staff member has follow-ups due later today and a few overdue ones.
  for (const s of staff) {
    const mine = byStaff.get(s.id)!.filter((l) => l.status === "FOLLOW_UP" || l.status === "CONTACTED");
    mine.slice(0, 3).forEach((lead, i) => {
      const fi = openFollowUpByLead.get(lead.id);
      const dueAt = i === 0 ? new Date(NOW.getTime() - int(2, 30) * 3600_000) : new Date(Math.min(istRangeFromKey(TODAY).end.getTime() - 60_000, NOW.getTime() + int(1, 6) * 3600_000));
      if (fi !== undefined) followUps[fi]!.dueAt = dueAt;
      else {
        const from = lead.status;
        if (from === "CONTACTED") {
          auditRows.push({ id: randomUUID(), userId: s.id, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: from, toValue: "FOLLOW_UP", createdAt: lead.lastCalledAt ?? NOW, metadata: { seed: true } });
          lead.status = "FOLLOW_UP";
        }
        followUps.push({ id: randomUUID(), leadId: lead.id, userId: s.id, dueAt, note: "Customer asked for a callback", status: "PENDING", createdAt: lead.lastCalledAt ?? NOW });
        openFollowUpByLead.set(lead.id, followUps.length - 1);
      }
    });
  }

  // ── Applications: convert a share of interested leads ──
  const STAGES: ApplicationStatus[] = ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "REJECTED", "DISBURSED", "CLOSED"];
  const PATHS: Record<ApplicationStatus, ApplicationStatus[]> = {
    DOCUMENTS_PENDING: ["DOCUMENTS_PENDING"],
    SUBMITTED_TO_BANK: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK"],
    UNDER_REVIEW: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW"],
    APPROVED: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED"],
    REJECTED: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "REJECTED"],
    DISBURSED: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "DISBURSED"],
    CLOSED: ["DOCUMENTS_PENDING", "SUBMITTED_TO_BANK", "UNDER_REVIEW", "APPROVED", "DISBURSED", "CLOSED"],
  };
  const apps: Prisma.LoanApplicationCreateManyInput[] = [];
  const history: Prisma.ApplicationStatusHistoryCreateManyInput[] = [];
  const documents: Prisma.DocumentCreateManyInput[] = [];
  const toConvert = conversions.sort((a, b) => a.day.localeCompare(b.day));
  const schemesByType = new Map<LoanType, typeof schemes>();
  for (const sc of schemes) schemesByType.set(sc.loanType, [...(schemesByType.get(sc.loanType) ?? []), sc]);
  let seq = 1;
  toConvert.forEach(({ lead, day: convDay }, i) => {
    const scheme = pick(schemesByType.get(lead.loanType) ?? schemes);
    const ageDays = Math.max(1, Math.round((NOW.getTime() - istRangeFromKey(convDay).start.getTime()) / 86_400_000));
    // Older conversions are further along. Keep a guaranteed spread across every stage.
    const maxStage = Math.min(STAGES.length - 1, Math.floor(ageDays / 2.5));
    let final: ApplicationStatus = i < STAGES.length ? STAGES[i]! : STAGES[Math.min(maxStage, weighted([[0, 22], [1, 14], [2, 16], [3, 12], [4, 9], [5, 18], [6, 9]] as const))]!;
    if (STAGES.indexOf(final) > maxStage + 2) final = STAGES[maxStage]!;
    const createdAt = atIst(convDay, 9 * 60 + 40, 12 * 60);
    const span = Math.max(60, NOW.getTime() - createdAt.getTime() - 3600_000);
    const steps = PATHS[final];
    const stepTimes = steps.map((_, k) => new Date(createdAt.getTime() + Math.floor((span * k) / steps.length)));
    const requested = Math.min(scheme.maxAmount, Math.max(scheme.minAmount, lead.loanAmount));
    const approved = Math.round((requested * (0.8 + rand() * 0.2)) / 10_000) * 10_000;
    const appId = randomUUID();
    const t = (s: ApplicationStatus) => stepTimes[steps.indexOf(s)] ?? null;
    apps.push({
      id: appId, applicationNo: `LD-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-S${String(seq++).padStart(4, "0")}`,
      leadId: lead.id, schemeId: scheme.id, bankId: scheme.bankId, ownerId: lead.assignedToId!, requestedAmount: requested,
      tenureMonths: Math.min(scheme.maxTenureMonths, Math.max(scheme.minTenureMonths, pick([12, 24, 36, 48, 60, 120, 180, 240]))),
      status: final,
      approvedAmount: steps.includes("APPROVED") ? approved : null,
      interestRate: steps.includes("APPROVED") ? Math.round((scheme.interestRateMin + rand() * (scheme.interestRateMax - scheme.interestRateMin)) * 100) / 100 : null,
      disbursedAmount: steps.includes("DISBURSED") ? approved : null,
      bankReference: steps.includes("SUBMITTED_TO_BANK") ? `${BANKS.find((b) => bankByCode.get(b.code) === scheme.bankId)?.code}/${int(100000, 999999)}` : null,
      rejectionReason: final === "REJECTED" ? pick(["CIBIL score below bank cut-off", "Income insufficient for requested EMI", "Employer not in approved list"]) : null,
      submittedAt: t("SUBMITTED_TO_BANK"), approvedAt: t("APPROVED"), rejectedAt: t("REJECTED"), disbursedAt: t("DISBURSED"), closedAt: t("CLOSED"),
      createdAt, updatedAt: stepTimes[stepTimes.length - 1]!,
    });
    steps.forEach((st, k) => history.push({
      id: randomUUID(), applicationId: appId, fromStatus: k === 0 ? null : steps[k - 1]!, toStatus: st, changedById: k >= 3 ? admin.id : lead.assignedToId!, createdAt: stepTimes[k]!,
      note: k === 0 ? "Application created" : st === "REJECTED" ? "Rejected by bank" : st === "DISBURSED" ? "Amount credited to customer" : null,
    }));
    // Converting: INTERESTED → CONVERTED
    auditRows.push({ id: randomUUID(), userId: lead.assignedToId, action: "LEAD_STATUS", entityType: "LEAD", entityId: lead.id, fromValue: "INTERESTED", toValue: "CONVERTED", createdAt, metadata: { seed: true } });
    lead.status = "CONVERTED";
    const fi = openFollowUpByLead.get(lead.id);
    if (fi !== undefined) { followUps[fi]!.status = "DONE"; followUps[fi]!.completedAt = createdAt; openFollowUpByLead.delete(lead.id); }

    // Documents: all verified once submitted; a realistic mix while still pending.
    const allVerified = final !== "DOCUMENTS_PENDING";
    scheme.requiredDocuments.forEach((type, k) => {
      const status = allVerified ? "VERIFIED" : weighted([["PENDING", 30], ["UPLOADED", 35], ["VERIFIED", 25], ["REJECTED", 10]] as const);
      const uploadedAt = status === "PENDING" ? null : new Date(createdAt.getTime() + (k + 1) * 3600_000 * int(1, 20));
      const up = uploadedAt && uploadedAt > NOW ? new Date(NOW.getTime() - int(5, 300) * 60_000) : uploadedAt;
      documents.push({
        id: randomUUID(), leadId: lead.id, type, status,
        storageKey: status === "PENDING" ? null : SEED_DOC_KEY, fileName: status === "PENDING" ? null : `${type.toLowerCase()}_${lead.name.split(" ")[0]!.toLowerCase()}.pdf`,
        mimeType: status === "PENDING" ? null : "application/pdf", sizeBytes: status === "PENDING" ? null : sampleSize,
        uploadedById: status === "PENDING" ? null : lead.assignedToId, uploadedAt: up,
        verifiedById: status === "VERIFIED" || status === "REJECTED" ? admin.id : null,
        verifiedAt: status === "VERIFIED" || status === "REJECTED" ? new Date(Math.min(NOW.getTime() - 60_000, (up ?? createdAt).getTime() + 3 * 3600_000)) : null,
        rejectionReason: status === "REJECTED" ? pick(["Image is blurred — please re-upload", "Document expired", "Name mismatch with PAN", "Pages missing"]) : null,
        createdAt,
      });
    });
  });

  // ── Write everything ──
  await chunked(leads, 1000, (rows) => db.lead.createMany({
    data: rows.map((l) => ({
      id: l.id, name: l.name, phone: l.phone, email: l.email, city: l.city, monthlyIncome: l.monthlyIncome, employmentType: l.employmentType,
      loanType: l.loanType, loanAmount: l.loanAmount, source: l.source, status: l.status, assignedToId: l.assignedToId, assignedAt: l.assignedAt,
      lastCalledAt: l.lastCalledAt, lastOutcome: l.lastOutcome, callCount: l.callCount, createdById: admin.id, createdAt: l.createdAt,
    })),
  }));
  await chunked(assignments, 5000, (rows) => db.leadAssignment.createMany({ data: rows }));
  await chunked(calls, 5000, (rows) => db.callLog.createMany({ data: rows }));
  await chunked(followUps, 5000, (rows) => db.followUp.createMany({ data: rows }));
  await chunked(apps, 1000, (rows) => db.loanApplication.createMany({ data: rows }));
  await chunked(history, 5000, (rows) => db.applicationStatusHistory.createMany({ data: rows }));
  await chunked(documents, 5000, (rows) => db.document.createMany({ data: rows }));
  await chunked(auditRows, 5000, (rows) => db.auditLog.createMany({ data: rows }));

  // Per-day target overrides (default is 100): a trainee on 80, a senior on 120 today.
  await db.dailyTarget.createMany({
    data: [
      ...dayKeys.map((k) => ({ userId: staff[2]!.id, date: istDateValue(k), target: 80 })),
      { userId: staff[6]!.id, date: istDateValue(TODAY), target: 120 },
    ],
    skipDuplicates: true,
  });

  const count = (s: string) => apps.filter((a) => a.status === s).length;
  console.log(`✔ users: 1 admin + ${staff.length} staff`);
  console.log(`✔ banks: ${BANKS.length}, schemes: ${schemes.length}`);
  console.log(`✔ leads: ${leads.length} (${UNASSIGNED} unassigned), calls: ${calls.length} (today: ${calls.filter((c) => istDateKey(c.calledAt as Date) === TODAY).length})`);
  console.log(`✔ follow-ups: ${followUps.length} (${followUps.filter((f) => f.status === "PENDING").length} pending), documents: ${documents.length}`);
  console.log(`✔ applications: ${apps.length} → ${STAGES.map((s) => `${s}:${count(s)}`).join(" ")}`);
  console.log(`✔ audit rows: ${auditRows.length + history.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
