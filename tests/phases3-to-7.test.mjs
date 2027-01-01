import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeTeacherAnalytics,
  moveItemByIndex,
} from "../web/src/lib/utils/teacher-analytics.ts";
import {
  buildAiCacheKey,
  checkDailyAiQuota,
  estimateAiCostUsd,
  redactPiiForAi,
  selectRelevantContext,
  validateAiExamRequest,
} from "../web/src/lib/utils/ai-education.ts";
import {
  isSafeRecordingUrl,
  isZoomTokenExpired,
  signZoomOAuthState,
  validateZoomMeetingInput,
  verifyZoomOAuthState,
} from "../web/src/lib/utils/zoom.ts";
import {
  validateSupportTicketInput,
  validateTenantBrandingInput,
} from "../web/src/lib/utils/admin-enhancements.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSource(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("Phase 3: teacher analytics and reorder helpers work accurately", () => {
  const overview = computeTeacherAnalytics([
    {
      courseId: "c1",
      title: "فيزياء",
      status: "published",
      enrollments: 10,
      revenue: 5000,
      avgCompletionPercent: 70,
      avgQuizPercent: 80,
      lessonsCount: 12,
    },
    {
      courseId: "c2",
      title: "كيمياء",
      status: "draft",
      enrollments: 5,
      revenue: 1500,
      avgCompletionPercent: 20,
      avgQuizPercent: 50,
      lessonsCount: 6,
    },
  ]);
  assert.equal(overview.totalEnrollments, 15);
  assert.equal(overview.totalRevenue, 6500);
  assert.equal(overview.avgCompletionPercent, 45);
  assert.equal(overview.avgQuizPercent, 65);
  assert.equal(overview.topCourses[0]?.courseId, "c1");
  assert.equal(overview.needsAttentionCourses[0]?.courseId, "c2");

  assert.deepEqual(moveItemByIndex(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItemByIndex(["a", "b"], 0, 5), ["a", "b"]);
});

test("Phase 4: AI quotas, cost tracking, PII redaction, cache key, and RAG context", () => {
  assert.equal(checkDailyAiQuota("tutor", 24), true);
  assert.equal(checkDailyAiQuota("tutor", 25), false);
  assert.equal(estimateAiCostUsd("gpt-4o-mini", 1000, 1000) > 0, true);
  assert.equal(
    buildAiCacheKey("t1", "tutor", "Hello") === buildAiCacheKey("t2", "tutor", "Hello"),
    false,
  );
  assert.equal(redactPiiForAi("راسلني student@example.com أو 01012345678").includes("student@"), false);
  assert.equal(redactPiiForAi("راسلني student@example.com أو 01012345678").includes("01012345678"), false);

  const ctx = selectRelevantContext(
    [
      { title: "مقدمة", content: "محتوى عام" },
      { title: "قانون أوم", content: "الجهد يساوي التيار في المقاومة" },
    ],
    "اشرح قانون أوم",
    500,
  );
  assert.equal(ctx.startsWith("### قانون أوم"), true);

  assert.equal(validateAiExamRequest({ topic: "أ", difficulty: "easy", count: 5, types: ["mcq"] }).ok, false);
  assert.equal(validateAiExamRequest({ topic: "الكهربية", difficulty: "hard", count: 5, types: [] }).ok, false);
  const okExam = validateAiExamRequest({
    topic: "الدوائر الكهربية",
    difficulty: "medium",
    count: 50,
    types: ["mcq", "true_false", "invalid"],
  });
  assert.equal(okExam.ok, true);
  if (okExam.ok) {
    assert.equal(okExam.count, 20);
    assert.deepEqual(okExam.types, ["mcq", "true_false"]);
  }

  // Ensure AI exam generator ALWAYS returns draft status
  const aiSrc = readSource("web/src/app/actions/ai.ts");
  assert.match(aiSrc, /status:\s*"draft"/);
  assert.doesNotMatch(aiSrc, /NEXT_PUBLIC_OPENAI_API_KEY|NEXT_PUBLIC_GEMINI_API_KEY/);
});

test("Phase 5: Zoom OAuth state HMAC, expiry, meeting & recording validation", () => {
  const secret = "test-zoom-secret-key";
  const token = signZoomOAuthState(
    { tenantId: "t1", teacherId: "u1", exp: Date.now() + 60_000 },
    secret,
  );
  assert.equal(verifyZoomOAuthState(token, secret)?.teacherId, "u1");
  assert.equal(verifyZoomOAuthState(token, "wrong-secret"), null);
  assert.equal(verifyZoomOAuthState(`${token}x`, secret), null);

  const expired = signZoomOAuthState(
    { tenantId: "t1", teacherId: "u1", exp: Date.now() - 1000 },
    secret,
  );
  assert.equal(verifyZoomOAuthState(expired, secret), null);

  assert.equal(isZoomTokenExpired("2020-01-01T00:00:00Z"), true);
  assert.equal(isZoomTokenExpired("2099-01-01T00:00:00Z"), false);
  assert.equal(
    validateZoomMeetingInput({
      topic: "مراجعة شاملة",
      startTimeIso: "2027-02-01T18:00:00Z",
      durationMinutes: 60,
    }).ok,
    true,
  );
  assert.equal(
    validateZoomMeetingInput({
      topic: "مراجعة",
      startTimeIso: "bad-date",
      durationMinutes: 60,
    }).ok,
    false,
  );
  assert.equal(isSafeRecordingUrl("https://zoom.us/rec/123"), true);
  assert.equal(isSafeRecordingUrl("javascript:alert(1)"), false);
  assert.equal(isSafeRecordingUrl("http://insecure.example/rec"), false);
});

test("Phase 6: tenant branding & support ticket validation reject unsafe inputs", () => {
  assert.equal(
    validateTenantBrandingInput({
      platformName: "أكاديمية النور",
      logoUrl: "https://cdn.example/logo.png",
      primaryColor: "#246afd",
      accentColor: "#17a99a",
    }).ok,
    true,
  );
  assert.equal(
    validateTenantBrandingInput({
      platformName: "أكاديمية",
      logoUrl: "javascript:alert(1)",
      primaryColor: "#246afd",
      accentColor: "#17a99a",
    }).ok,
    false,
  );
  assert.equal(
    validateTenantBrandingInput({
      platformName: "أكاديمية",
      logoUrl: "//evil.com/x.png",
      primaryColor: "#246afd",
      accentColor: "#17a99a",
    }).ok,
    false,
  );
  assert.equal(
    validateTenantBrandingInput({
      platformName: "أكاديمية",
      primaryColor: "red",
      accentColor: "#17a99a",
    }).ok,
    false,
  );
  assert.equal(validateSupportTicketInput({ subject: "م", body: "تفاصيل كافية" }).ok, false);
  assert.equal(validateSupportTicketInput({ subject: "مشكلة في الدفع", body: "لم يتفعل الكورس بعد الدفع" }).ok, true);
});

test("Phase 7: consolidated SQL migration enforces RLS, locks down secrets, and has zero DROP TABLE", () => {
  const sql = readSource("supabase/migrations/patch_ai_and_zoom_admin.sql");
  for (const tbl of [
    "ai_usage_logs",
    "ai_response_cache",
    "ai_saved_summaries",
    "zoom_connections",
    "live_session_attendance",
    "live_session_recordings",
    "audit_logs",
    "support_tickets",
    "support_ticket_messages",
    "tenant_branding",
  ]) {
    assert.match(sql, new RegExp(`alter table public\\.${tbl} enable row level security`, "i"));
  }
  assert.match(sql, /revoke all on public\.zoom_connections from public, anon, authenticated/i);
  assert.match(sql, /revoke all on public\.ai_response_cache from public, anon, authenticated/i);
  assert.match(sql, /revoke insert, update, delete on public\.audit_logs from public, anon, authenticated/i);
  assert.match(sql, /create index if not exists courses_tenant_status_created_idx/i);
  assert.doesNotMatch(sql, /drop table/i);
});
