# Ufuq (أُفُق) — Development Roadmap & Evolution Log

> Persistent progress tracker for evolving the existing **Ufuq** platform (Next.js 16 App Router + TypeScript + Supabase PostgreSQL/Auth/Storage/RLS + Paymob).
> **Branch preserved:** `multitenant` (local only — no auto commit/push/merge/deploy).

---

## Architecture Snapshot (Do Not Re-analyze)

- **App root:** `web/` (Next.js 16.5.3, React 19, TypeScript 5, Tailwind CSS 4, `@supabase/ssr`).
- **Database:** `supabase/schema.sql`, `supabase/storage.sql`, 16 idempotent migrations in `supabase/migrations/`, verification in `supabase/verification/`.
- **Multi-tenancy:** `tenant_id uuid not null` on tenant tables + RLS + `SECURITY DEFINER` RPC tenant enforcement (`patch_multitenant.sql`, `patch_tenant_enforcement.sql`, `patch_security_audit.sql`, `verify_post_multitenant.sql`).
- **Tests:** `tests/*.test.mjs` (`node:test`), `web/e2e/*.spec.ts` (Playwright Demo Mode).
- **Important note on uncommitted pre-existing edits:** Branch `multitenant` already had local edits for Playwright E2E setup, `NEXT_PUBLIC_UFUQ_DEMO_MODE`, `safe-redirect`, and `xlsx@0.20.3` (from SheetJS CDN). All preserved untouched.
- **Note on running tests on Windows PowerShell:** `npm.ps1` is blocked by execution policy; use `node --test tests/*.test.mjs` or `npm.cmd`.

---

## Phase Status

| Phase | Scope | Status |
|---|---|---|
| **Phase 1** | Security, stability, and Multi-Tenant audit + high-priority safe fixes | **Completed (code + unit tests)** |
| **Phase 2** | Student experience (Learning Path, Smart Notes, Analytics, Gamification, Discussions) | **Completed (code + SQL migration + unit tests)** |
| **Phase 3** | Teacher dashboard & Advanced Course Builder | **Completed (code + unit tests)** |
| **Phase 4** | AI education features (Tutor/RAG, Exam Generator, Lecture Summaries) | **Completed (code + SQL migration + unit tests)** |
| **Phase 5** | Zoom live classes (OAuth, scheduling, recordings, attendance) | **Completed (code + SQL migration + unit tests)** |
| **Phase 6** | Admin dashboard, audit logs, support tickets, tenant branding | **Completed (code + SQL migration + unit tests)** |
| **Phase 7** | Performance indexes, security regression tests & final QA | **Completed (code + tests + typecheck/lint)** |

---

## Phase 1 Summary — Security, Stability & Multi-Tenant Audit

### 1. What Already Existed
- Comprehensive prior security hardening (`docs/reports/SECURITY_REPORT.md` + `patch_security_audit.sql`):
  - Paymob HMAC verification, amount verification (`parsePaymobAmountCents`), refund/void flagging (`patch_paymob_refund_void.sql`), server-only reference binding (`set_online_order_reference` revoked from `authenticated`).
  - Atomic hashed OTP verification (`verify_verification_code` RPC with `FOR UPDATE` + SHA-256).
  - Trusted origin resolution (`getSiteUrl()` only, no spoofed `Host`/`Origin` headers).
  - HTML escaping (`escapeHtml`) across email templates and CSV formula injection protection (`report-csv.ts`).
  - Baseline HTTP security headers and CSP in `web/next.config.ts`.
  - Role-based route gating in `web/src/proxy.ts` + server-side `requireSession`/`requireRole`.
  - `createAdminClient(tenantId)` fails closed on missing/invalid UUID.
  - `xlsx` already upgraded to SheetJS `0.20.3` (closing SEC-07 from the prior report).
  - Existing live PostgreSQL RLS / tenant-isolation / security tests in `tests/`.

### 2. Gaps Found in Phase 1 Audit
1. **Non-fail-closed tenant check in course purchase actions:** `web/src/app/actions/orders.ts` and `web/src/app/actions/payments.ts` checked `(courseTenantId && courseTenantId !== session.tenantId)`, which would theoretically allow a `null` `tenant_id` through.
2. **Receipt upload validation bypassed on empty MIME & no magic-byte check:** `orders.ts` only checked `if (receipt.type && !allowedMime.test(receipt.type))`, allowed unknown content types as `application/octet-stream`, and didn't verify file magic bytes or extension/content consistency.
3. **Missing daily cap on WhatsApp OTP resends (SEC-09):** `resendCustomCodeAction` in `web/src/app/actions/auth.ts` only enforced a 60-second cooldown with no 24-hour cap per target.
4. **Missing `audit_logs` table / centralized audit trail** (planned for Phase 6 non-destructive migration patch).
5. **No application/edge rate limiting** on general auth/API routes (currently relies on Supabase Auth limits + OTP cooldown/daily cap + 5-attempt lock).
6. **CSP `frame-src 'self' https:` and `script-src 'unsafe-inline'`:** Documented trade-off for Next.js hydration and Paymob 3DS frames; verify live on Staging.
7. **Live Docker PostgreSQL tests skipped locally** because Docker Desktop daemon was not running in this environment.

### 3. Implemented in Phase 1
- **Fail-closed tenant checks:** Tightened `orders.ts` and `payments.ts` to reject any course where `courseTenantId !== session.tenantId`.
- **Hardened receipt upload validation:** Added pure helper `web/src/lib/utils/file-upload.ts` (`sanitizeUploadFilename`, `detectReceiptMagicType`, `validateReceiptBytes`) verifying size (<= 5 MB), allowed extension, MIME if supplied, magic bytes (JPEG/PNG/GIF/WEBP/HEIC/PDF), and extension-vs-content match (prevents PDF-as-PNG / HTML-as-PNG). Wired into `orders.ts`, uploading with the detected `contentType`.
- **Daily OTP resend cap (SEC-09):** Added `MAX_OTP_PER_DAY = 5` check in `web/src/app/actions/auth.ts` scoped to `(tenant_id, target)` over the last 24 hours.
- **Regression tests:** Added `tests/phase1-hardening.test.mjs` covering upload validation, path traversal sanitization, fail-closed tenant checks, and daily OTP cap wiring.

### 4. Files Changed / Added
- Added: `web/src/lib/utils/file-upload.ts`
- Edited: `web/src/app/actions/orders.ts`
- Edited: `web/src/app/actions/payments.ts`
- Edited: `web/src/app/actions/auth.ts`
- Added: `tests/phase1-hardening.test.mjs`
- Added: `docs/UFUQ_DEVELOPMENT_ROADMAP.md`

### 5. Database Changes
- **None.** No destructive SQL, no migration changes, no production data touched.

### 6. Verification & Tests
- See Phase 1 final response for exact test/typecheck/lint results.
- Live PostgreSQL tests (`PG_CONTAINER=ufuq-pg`) require starting Docker Desktop locally and remain skipped when the daemon is unavailable.

### 7. Remaining Open Items (Non-Blocking for Phase 2)
- Start Docker Desktop and run live PostgreSQL suite (`PG_CONTAINER=ufuq-pg node --test tests/*.test.mjs`).
- Verify `patch_security_audit.sql` and `patch_paymob_refund_void.sql` are applied on Staging before Production.
- Verify Supabase Auth dashboard settings (Site URL, explicit Redirect URLs, leaked password protection).
- Add centralized `audit_logs` table + UI viewer (Phase 6).
- Consider edge/WAF rate limiting (e.g., Vercel Firewall / Upstash) for auth & `/api/visits`.
- Ensure `NEXT_PUBLIC_UFUQ_DEMO_MODE` is never set to `1` in production deployments.

### 8. Next Step — Phase 2 (Student Experience)
Completed — see below.

---

## Phase 2 Summary — Student Experience

### Implemented Modules
1. **Personalized Learning Path:** Prioritized sequence (weak courses → in-progress → unstarted → completed), category-matched course recommendations, and tenant-scoped learning goals CRUD (`student_learning_goals`).
2. **Smart Notes:** Per-lesson notes with video timestamp (`mm:ss` / `h:mm:ss`) parsing/formatting, tags, search, tag filter, edit, and delete (`lesson_notes`).
3. **Student Analytics:** Overall completion %, quiz average & pass rate, assignments submission ratio, strengths (≥75% / ≥80% completion), and weaknesses (<60% / low progress) computed from existing real data.
4. **Gamification:** XP ledger (`gamification_events`) + profiles (`gamification_profiles`) + level curve + Cairo-safe daily streak + 6 badges + non-PII tenant leaderboard RPC (`get_tenant_leaderboard`). Anti-abuse: `award_student_xp` is `service_role`-only, idempotent via unique `(tenant_id, student_id, event_type, source_id)`, and daily-capped for UGC (`note_created`, `discussion_post`). Wired into `progress.ts` (`lesson_complete`) and `student-experience.ts` (`goal_completed`, `note_created`, `discussion_post`).
5. **Lesson Discussions / Q&A:** Threaded student questions & teacher replies, moderation (`is_pinned`, `is_resolved`, `is_hidden`) restricted to course teacher/admin, and best-effort notifications via existing `notifications` table (`lesson_discussions`).

### Files Added / Changed
- SQL migration (idempotent, non-destructive, not yet applied to DB): `supabase/migrations/patch_student_experience.sql`
- Pure utils: `web/src/lib/utils/student-analytics.ts`, `web/src/lib/utils/gamification.ts`, `web/src/lib/utils/student-tools.ts`
- Services: `web/src/lib/services/student-experience.ts`
- Actions: `web/src/app/actions/student-experience.ts`, `web/src/app/actions/progress.ts`
- UI: `web/src/components/learning/StudentExperiencePanel.tsx`, `web/src/components/learning/LessonToolsPanel.tsx`
- Wired into: `web/src/app/dashboard/page.tsx`, `web/src/components/courses/CoursePlayer.tsx`, `web/src/app/learn/[courseId]/page.tsx`
- Tests: `tests/phase2-student-experience.test.mjs`

### Remaining Open Items
- Apply `supabase/migrations/patch_student_experience.sql` on Staging (after backup) before Production and register it in `scripts/staging-migrate.ps1` / `docker-compose.yml` once ready for CI live-DB tests.
- Video player iframe timestamp seeking (current YouTube/embed URLs lack unified JS seek API; timestamps are saved, displayed, and editable manually).
- Quiz/assignment server-side XP hookups can be added in Phase 3 if desired.

### Next Step — Phase 3 (Teacher Dashboard & Course Management)
Completed — see below.

---

## Phases 3–7 Execution Summary

### Phase 3 — Teacher Dashboard & Course Management
- Added pure analytics (`web/src/lib/utils/teacher-analytics.ts`), shared anti-abuse XP helper (`web/src/lib/services/gamification-server.ts`), tenant-checked section/lesson reorder server actions (`web/src/app/actions/teacher-enhancements.ts`), and drag-and-drop + accessible arrow reorder builder (`web/src/components/teacher/CourseReorderBuilder.tsx`).

### Phase 4 — AI Education Features
- Added interchangeable server-only AI provider (`web/src/lib/services/ai-provider.ts`, supports `openai` / `gemini` with economical defaults `gpt-4o-mini` / `gemini-2.0-flash`).
- Added pure helpers (`web/src/lib/utils/ai-education.ts`): daily quotas, USD cost estimation, SHA-256 cache keys, PII redaction (emails/phones stripped before external API calls), lightweight RAG context selector (no paid vector DB required), and exam validation.
- Added server actions (`web/src/app/actions/ai.ts`): `askAiTutorAction` (enrollment/tenant-gated + cached), `generateAiExamDraftAction` (teacher/admin-only, always returns `status: "draft"` for review), `summarizeLectureAction`, `saveLectureSummaryAction`.

### Phase 5 — Zoom Live Classes
- Added pure OAuth state HMAC signing/verification (`timingSafeEqual`), token expiry check, meeting validation, and safe HTTPS recording URL check (`web/src/lib/utils/zoom.ts`).
- Added server-only Zoom service with automatic token refresh (`web/src/lib/services/zoom.ts`), OAuth callback route (`web/src/app/api/integrations/zoom/callback/route.ts`), and server actions (`web/src/app/actions/zoom.ts`) for connect/disconnect, meeting scheduling, attendance tracking, and authorized recording management.

### Phase 6 — Admin & Multi-Tenant Enhancements
- Added pure validators (`web/src/lib/utils/admin-enhancements.ts`) rejecting `javascript:` / `//` logo URLs and invalid hex colors.
- Added server actions (`web/src/app/actions/admin-enhancements.ts`): `logAuditEvent`, `updateTenantBrandingAction`, `createSupportTicketAction`, `updateSupportTicketStatusAction`.
- Added admin pages: `web/src/app/admin/audit-logs/page.tsx`, `web/src/app/admin/tickets/page.tsx`, `web/src/app/admin/branding/page.tsx`.

### Phase 7 — Performance & Final QA
- Added idempotent migration `supabase/migrations/patch_ai_and_zoom_admin.sql` (Phases 4–6 tables with strict RLS + Phase 7 performance indexes; zero `DROP TABLE`).
- Added comprehensive regression tests `tests/phases3-to-7.test.mjs`.

### Required Environment Credentials (Manual Setup)
- **AI (Phase 4):** `AI_PROVIDER` (`openai` or `gemini`), `AI_MODEL` (optional), `OPENAI_API_KEY` or `GEMINI_API_KEY` (server-only).
- **Zoom (Phase 5):** `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_STATE_SECRET` (optional fallback to secret), and configure OAuth Redirect URL: `<NEXT_PUBLIC_SITE_URL>/api/integrations/zoom/callback`.

### Pending Manual / Ops Steps (Not Applied Automatically)
1. Back up Staging DB, then apply `supabase/migrations/patch_student_experience.sql` and `supabase/migrations/patch_ai_and_zoom_admin.sql` on Staging first before Production.
2. Start Docker Desktop locally and run live PostgreSQL RLS suite (`PG_CONTAINER=ufuq-pg node --test tests/*.test.mjs`).
3. Configure Supabase Auth settings (Site URL, explicit Redirect URLs, leaked password protection) and verify Paymob 3DS under CSP on Staging.
4. Ensure `NEXT_PUBLIC_UFUQ_DEMO_MODE` is never `1` in production.

---

## Production Readiness Verification (2027-01-01)

- **Branch verified:** `multitenant` (all uncommitted changes preserved; no deploy/push/merge/commit/DB mutation).
- **Docker PostgreSQL live RLS/RPC suite (`PG_CONTAINER=ufuq-db-1`):** **31/31 PASSED, 0 failed, 0 skipped** (`phase1-security`, `security-audit`, `tenant-isolation`, `staging-artifacts`, including `verify_post_multitenant.sql`).
- **Pending SQL migrations destructive scan:** **0 matches** for `DROP TABLE`, `TRUNCATE`, or `DELETE FROM`.
- **Migration helper mismatch FIXED & verified:**
  - Verified `public.current_tenant_id()` on `ufuq-db-1`: returns `uuid`, `STABLE SECURITY DEFINER`, `SET search_path TO 'public'`, `EXECUTE` granted to `PUBLIC`/`anon`/`authenticated`/`ufuq`.
  - Replaced `public.app_current_tenant_id()` → `public.current_tenant_id()` in `supabase/migrations/patch_student_experience.sql` (31 occurrences) and `supabase/migrations/patch_ai_and_zoom_admin.sql` (29 occurrences) + updated `tests/phase2-student-experience.test.mjs`.
  - Registered both migrations (no duplicates) at the end of `$freshOrder` and `$upgradeOrder` in `scripts/staging-migrate.ps1`.
  - Related tests (`phase2-student-experience`, `phases3-to-7`, `staging-artifacts` with `PG_CONTAINER=ufuq-db-1`): **13/13 PASSED (`exit 0`)**.
  - Dry-run (`BEGIN ... ROLLBACK`) of both migrations on local `ufuq-db-1`: **PASSED (`exit 0`, rolled back cleanly)**.
- **Environment examples gap:** `.env.example` and `web/.env.local.example` do not yet list optional Phase 4/5 AI & Zoom variables (`AI_PROVIDER`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`).
- **Backup & recovery:** `scripts/staging-migrate.ps1` enforces `-ConfirmStaging` and runs `pg_dump` custom-format backup into `backups/` before any SQL executes.
- **Verdict:** **Ready for Staging migration** (`scripts/staging-migrate.ps1 -DatabaseUrl $env:STAGING_DB_URL -Mode upgrade -ConfirmStaging`) after backup, followed by Staging Paymob 3DS/CSP and smoke checks.

---

## Final Local CI Verification (2027-01-01)
- Formatted 17 new Phases 1–7 files with Prettier (`--write`); zero logic changed.
- **`npm run verify`:** **PASSED (`exit 0`)**
  - `format:check`: **PASS**
  - `typecheck` (`next typegen && tsc --noEmit`): **PASS**
  - `lint` (`eslint`): **PASS**
  - `test` (`node --test tests/*.test.mjs`): **121 pass / 0 fail / 9 skipped** (live PG already verified **31/31 pass** with `PG_CONTAINER=ufuq-db-1`)
  - `build` (`next build`): **PASS** (`47/47` pages)
- **`npm run e2e` (Playwright Chromium, Demo Mode):** **19 / 19 PASSED (`exit 0`, 2.3m)**
- Still pending (manual, outside repo): commit/push to `multitenant`, Staging migration + Paymob 3DS/CSP verification, Production backup + env vars + migration.
