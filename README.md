# LoanDesk CRM — Loan Sales & Call Centre CRM

A complete CRM for a loan intermediary (~20 staff). Every morning the admin imports and distributes leads. Each sales executive works through about **100 calls a day**: pitching schemes, logging outcomes and scheduling follow-ups. They then collect documents and push applications through the partner banks until disbursal.

- **Desktop admin portal**: `/admin`
- **Staff portal** (responsive, phone-friendly): `/staff`
- **Mobile admin app**: `/mobile/admin`. Same login and same server logic, with an app-style UI. On a wide screen it is shown centred in a 390px phone frame.

## Features

| Area | What you can do |
| --- | --- |
| Auth & access | JWT session in an httpOnly cookie, bcrypt hashes. Two roles (ADMIN / STAFF), checked on the **server** for every query, action and API route. Deactivating a user or resetting their password revokes their sessions on the very next request (`tokenVersion`). |
| Leads | Search, filters (status, assignee, loan type, source, date) and pagination. Manual add/edit/close/delete. Bulk **CSV/XLSX import** with preview, shared validation, duplicate-phone detection (in the file and against the CRM), a downloadable error report and sample CSV/XLSX files. |
| Distribution | Manually assign selected leads. **Auto-distribute equally** among active staff, with a preview; extra leads go to the least-loaded people. **Reassign unworked leads**, e.g. from absent or deactivated staff. Workload table. Every assignment is audited. |
| Calling | Today's queue and target progress. Tap-to-call. One-screen call logging (outcome, disposition, remarks, follow-up presets, keyboard shortcuts). **Save & next** jumps straight to the next lead in priority order. |
| Follow-ups | Today / upcoming / overdue / done, reschedule, mark done. The admin sees the whole floor. |
| Documents | PDF/JPG/PNG uploads of at most 4 MB, with the real file signature checked. Private storage; files are only served through **60-second signed URLs**. Admin verification queue; rejection requires a reason; re-upload after rejection. |
| Applications | Banks and schemes (rate, amount and tenure ranges, required documents). Applications move DOCUMENTS_PENDING → SUBMITTED_TO_BANK → UNDER_REVIEW → APPROVED / REJECTED → DISBURSED → CLOSED. Submission is blocked until every required document is verified. Each change is recorded in a full status history. |
| Dashboards & reports | Calls today vs target, interested leads, follow-ups, pipeline by stage, approved/disbursed amounts, leaderboard. Targets (default 100, editable per person and per day). Reports by date range and employee (calls, conversion funnel, bank-wise and scheme-wise), with CSV export. Personal performance charts for staff. |
| Themes | Light, dark and system modes plus 5 accent themes (Indigo, Emerald, Violet, Rose, Amber), saved per browser. |

All "today" numbers use the **Asia/Kolkata** day (`src/server/time.ts`).

## Tech stack

Next.js 16 (App Router, Server Actions, React 19 + React Compiler) · TypeScript · Tailwind CSS v4 + shadcn/ui (Base UI) · Prisma 6 + PostgreSQL (Supabase) · Supabase Storage (private bucket) · jose (JWT) + bcryptjs · Zod 4 · Recharts · Vitest · Vercel.

## Project structure

```
prisma/
  schema.prisma          12 models, enums, indexes
  migrations/            SQL migrations (prisma migrate deploy)
  seed.ts                re-runnable demo data
src/
  proxy.ts               coarse route gating (Next 16 "proxy", formerly middleware)
  server/                ← all business rules live here, shared by desktop + mobile
    auth/                jwt.ts, session.ts (requireUser/requireAdmin/requireStaff), password.ts
    policies.ts          who can see/do what (pure, unit-tested)
    workflow/            state machines: lead.ts, document.ts, application.ts, distribution.ts
    services/            one module per feature (leads, distribution, calls, followups,
                         documents, applications, banks, dashboard, reports, targets, employees)
    storage/             Supabase / local signed-URL storage drivers
    time.ts              Asia/Kolkata day maths
    audit.ts, action.ts, api.ts, errors.ts, db.ts
  features/<feature>/    actions.ts (server actions) + schemas.ts + components/ (desktop UI)
  features/mobile/       mobile-only UI components (cards, sheets) calling the same actions
  components/
    ui/                  shadcn/ui primitives
    shared/              page header, stat cards, badges, filters, confirm dialogs, theme switcher
    shell/               desktop sidebar + top bar
    mobile/              phone frame, top bar, bottom nav, "More" sheet, bottom sheets
    charts/              Recharts wrappers themed via CSS variables
  app/
    login/  admin/*  staff/*  mobile/admin/*  api/*
tests/                   permissions, distribution, state transitions
```

Every mutation follows the same path: **UI → server action (`features/*/actions.ts`) → `require*()` → service (`server/services/*`) → policy + state machine → Prisma transaction + audit row**. The mobile portal imports the same actions and services; only the presentation differs.

## Database diagram

```mermaid
erDiagram
  User ||--o{ Lead : "assigned"
  User ||--o{ LeadAssignment : "receives / gives"
  User ||--o{ CallLog : makes
  User ||--o{ FollowUp : owns
  User ||--o{ LoanApplication : owns
  User ||--o{ DailyTarget : has
  User ||--o{ AuditLog : performs
  User ||--o{ ApplicationStatusHistory : changes
  Lead ||--o{ LeadAssignment : history
  Lead ||--o{ CallLog : has
  Lead ||--o{ FollowUp : has
  Lead ||--o{ Document : "has (one per type)"
  Lead ||--o{ LoanApplication : "applies for"
  Bank ||--o{ LoanScheme : offers
  Bank ||--o{ LoanApplication : receives
  LoanScheme ||--o{ LoanApplication : "chosen in"
  LoanApplication ||--o{ ApplicationStatusHistory : "status changes"

  User { string id PK; string email UK; Role role; bool isActive; int tokenVersion; int defaultDailyTarget }
  Lead { string id PK; string phone UK; LeadStatus status; string assignedToId FK; LoanType loanType; int loanAmount; int callCount }
  LeadAssignment { string id PK; string leadId FK; string assignedToId FK; string assignedById FK; AssignmentMethod method }
  CallLog { string id PK; string leadId FK; string userId FK; CallOutcome outcome; datetime calledAt }
  FollowUp { string id PK; string leadId FK; string userId FK; datetime dueAt; FollowUpStatus status }
  Document { string id PK; string leadId FK; DocumentType type; DocumentStatus status; string storageKey; string rejectionReason }
  Bank { string id PK; string code UK; string name UK; bool isActive }
  LoanScheme { string id PK; string bankId FK; LoanType loanType; float interestRateMin; int minAmount; int maxAmount; DocumentType[] requiredDocuments }
  LoanApplication { string id PK; string applicationNo UK; string leadId FK; string schemeId FK; string bankId FK; string ownerId FK; ApplicationStatus status; int approvedAmount; int disbursedAmount }
  ApplicationStatusHistory { string id PK; string applicationId FK; ApplicationStatus fromStatus; ApplicationStatus toStatus; string changedById FK }
  DailyTarget { string id PK; string userId FK; date date; int target }
  AuditLog { string id PK; string userId FK; string action; string entityType; string entityId; string fromValue; string toValue; json metadata }
```

Key indexes: `Lead(assignedToId,status)`, `Lead(status,createdAt)`, `CallLog(userId,calledAt)`, `FollowUp(userId,status,dueAt)`, `Document(status,uploadedAt)`, `LoanApplication(ownerId,status)`, `(bankId,status)`, `(schemeId,status)`, `DailyTarget(userId,date)` unique, `Document(leadId,type)` unique.

### Workflows (enforced in `src/server/workflow/*`, invalid moves are rejected)

- **Lead:** NEW → ASSIGNED → CONTACTED → INTERESTED / NOT_INTERESTED / FOLLOW_UP → CONVERTED / CLOSED
- **Call outcome:** CONNECTED (needs a disposition), NO_ANSWER, BUSY, SWITCHED_OFF, WRONG_NUMBER (closes the lead), CALLBACK (needs a follow-up time)
- **Document:** PENDING → UPLOADED → VERIFIED / REJECTED (reason required) → re-upload
- **Application:** DOCUMENTS_PENDING → SUBMITTED_TO_BANK (all required docs verified) → UNDER_REVIEW → APPROVED / REJECTED → DISBURSED → CLOSED. Staff may submit and mark under review; approve, reject, disburse and close are admin-only.

Every status change stores the user and time: `AuditLog` for leads, documents, assignments and user admin, and `ApplicationStatusHistory` for applications.

## Getting started (local)

Requirements: Node 20+ and a PostgreSQL database (a free Supabase project works, or any local Postgres).

```bash
git clone <repo> loandesk && cd loandesk
cp .env.example .env          # fill in DATABASE_URL, DIRECT_URL, AUTH_SECRET (see below)
npm install                   # also runs prisma generate
npx prisma migrate deploy     # create tables
npm run db:seed               # demo data (safe to re-run)
npm run dev                   # http://localhost:3000
```

For local development without Supabase Storage, set `STORAGE_DRIVER="local"`. Uploaded files are then written to `./.uploads` and served through HMAC-signed, 60-second URLs. Use `supabase` in production, because Vercel's filesystem is not persistent.

Other scripts: `npm run build`, `npm test` (Vitest), `npm run typecheck`, `npm run lint`, `npm run db:migrate` (create a new migration in development).

> Windows note: run the tests from a path with an upper-case drive letter (e.g. `D:\project`). Vitest loads two module instances when the shell reports the drive as `d:`.

## Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection used at runtime. On Supabase/Vercel use the **transaction pooler** (port 6543) with `?pgbouncer=true&connection_limit=1`. |
| `DIRECT_URL` | yes | Direct/session connection (port 5432) used by Prisma migrations. Locally it can equal `DATABASE_URL`. |
| `AUTH_SECRET` | yes | At least 32 random characters, used to sign session JWTs and local file URLs. `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `STORAGE_DRIVER` | yes | `supabase` (production) or `local` (development only). |
| `SUPABASE_URL` | with supabase | `https://<ref>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | with supabase | Service-role key. Server-only: it is never sent to the browser. |
| `SUPABASE_BUCKET` | no | Private bucket name (default `loan-documents`). It is created automatically as **private** with a 4 MB limit and PDF/JPG/PNG MIME types. |

`.env*` files are git-ignored; only `.env.example` is committed.

## Test credentials (seed)

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@demo.com` | `Admin@123` |
| Staff | `staff1@demo.com` … `staff20@demo.com` | `Staff@123` |

The seed creates 5 banks and 10 schemes (fictional names), **3,000 fictional leads** (420 unassigned), about 21k call logs over the last 30 days, follow-ups (overdue, due today and upcoming), about 1.8k documents in every state, and 386 applications spread across every stage with full status history. Two staff have daily-target overrides. All of it is generated **relative to today**, so the dashboards always have data.

**Re-running is safe.** Users, banks and schemes are upserted (passwords reset to the demo values). Everything generated for seed leads (`source` starting with `SEED_`) is deleted and rebuilt. Leads you create or import yourself are never touched.

## URLs

| | |
| --- | --- |
| Login | `/login` |
| Admin (desktop) | `/admin`, `/admin/leads`, `/admin/leads/import`, `/admin/distribution`, `/admin/follow-ups`, `/admin/documents`, `/admin/applications`, `/admin/banks`, `/admin/employees`, `/admin/targets`, `/admin/reports` |
| Staff | `/staff`, `/staff/leads`, `/staff/follow-ups`, `/staff/documents`, `/staff/applications`, `/staff/performance` |
| Mobile admin | `/mobile/admin` (+ `/leads`, `/distribution`, `/applications`, `/follow-ups`, `/documents`, `/banks`, `/employees`, `/targets`, `/reports`) |

## Deployment (Vercel + Supabase)

1. **Supabase:** create a project. Under *Project Settings → Database → Connection string*, copy the **Transaction pooler** URI (port 6543) into `DATABASE_URL` (append `?pgbouncer=true&connection_limit=1`), and the **Session pooler / direct** URI (port 5432) into `DIRECT_URL`. Under *Project Settings → API*, copy the project URL and the `service_role` key.
2. **Migrate and seed** from your machine, with those values in `.env`:
   ```bash
   npx prisma migrate deploy
   npm run db:seed        # with STORAGE_DRIVER=supabase it also creates the private bucket
   ```
3. **Vercel:** import the Git repository (framework: Next.js; the build command `npm run build` already runs `prisma generate`). Add `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_BUCKET` for the Production (and Preview) environments, then deploy.
4. Open `https://<app>.vercel.app/login` and sign in with the demo credentials. Mobile admin: `https://<app>.vercel.app/mobile/admin`.

For later schema changes, run `npx prisma migrate dev --name <change>` locally, commit the migration, and run `npx prisma migrate deploy` against production before or as part of the deploy.

## Security notes

- Every server action, page and route handler resolves the user with `requireUser()`. That function verifies the JWT and then re-reads the user from the database (`isActive`, `tokenVersion`). The proxy only does coarse redirects.
- Services take an `actor` and apply `policies.ts` scopes (`assignedToId = me`, `ownerId = me`), so a staff member cannot read or change another person's leads, documents, applications or follow-ups, even with a crafted request.
- Inputs are validated with Zod on the server (the import preview uses the same schemas in the browser).
- Documents live in a private bucket. `/api/documents/:id/view` checks access, then redirects to a URL that is valid for 60 seconds. Uploads are checked for MIME type, size (≤ 4 MB) and magic bytes.
- Destructive actions ask for confirmation. Status changes and admin actions are written to `AuditLog`.

## Assumptions

- Phone numbers are Indian mobiles (10 digits starting with 6–9; `+91`, spaces and dashes are accepted and normalised). The phone number is the unique key for duplicate detection.
- A customer = a lead. Documents belong to the lead (one per document type) and are reused across that customer's applications.
- An application can be created from an INTERESTED or FOLLOW_UP lead (or a lead that is already CONVERTED). Creating it converts the lead.
- When a lead is reassigned, its open applications and pending follow-ups move with it.
- Staff can submit applications to the bank and mark them under review. Bank decisions (approve, reject, disburse, close) are admin actions.
- Amounts are whole rupees. "Today", daily targets and reports use the Asia/Kolkata calendar day.
- The partner banks and schemes in the seed are fictional.

## Known limitations

- Calls are logged manually: there is no telephony or dialler integration. `tel:` links open the phone's dialler.
- There are no email/SMS/WhatsApp notifications and no real-time push; pages refresh on navigation and after actions.
- Login has no rate limiting or 2FA. Add an edge rate limiter (e.g. Upstash) before going public.
- The lead import is processed in a single request (up to 5,000 rows); larger files should be split.
- Tests cover the pure domain layer (permissions, distribution, transitions, IST maths). There are no browser E2E tests in the repo.
- Seeded documents all point at the same small sample PDF.
