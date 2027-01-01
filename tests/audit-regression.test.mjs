import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeNextPath,
  normalizeRegisterRole,
  canRoleAccessPath,
  resolvePostAuthDestination,
  buildAuthUrl,
} from "../web/src/lib/utils/safe-redirect.ts";
import {
  formatCoursesCount,
  formatInstructorName,
  formatLessonsCount,
  formatMinutes,
  formatPrice,
  formatSectionsCount,
  getCourseBenefitItems,
  getCoursePurchaseEligibility,
  getCourseQualityIssues,
  looksLikeEmailHandle,
} from "../web/src/lib/utils/format.ts";
import { absoluteUrl, getSiteUrl, resolveOgImageUrl } from "../web/src/lib/utils/site-url.ts";

test("sanitizeNextPath allows safe internal checkout and page paths", () => {
  assert.equal(sanitizeNextPath("/checkout/oop-d33p"), "/checkout/oop-d33p");
  assert.equal(sanitizeNextPath("/courses/oop-d33p?tab=curriculum"), "/courses/oop-d33p?tab=curriculum");
  assert.equal(sanitizeNextPath("/orders"), "/orders");
  assert.equal(sanitizeNextPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeNextPath("/certificates"), "/certificates");
  assert.equal(sanitizeNextPath("/notifications"), "/notifications");
  assert.equal(sanitizeNextPath("/"), "/");
});

test("sanitizeNextPath rejects open redirects and auth loops", () => {
  assert.equal(sanitizeNextPath("https://evil.com"), null);
  assert.equal(sanitizeNextPath("//evil.com/checkout/oop-d33p"), null);
  assert.equal(sanitizeNextPath("/\\evil.com"), null);
  assert.equal(sanitizeNextPath("/%2f/evil.com"), null);
  assert.equal(sanitizeNextPath("/login"), null);
  assert.equal(sanitizeNextPath("/register?role=teacher"), null);
  assert.equal(sanitizeNextPath("/verify-email"), null);
  assert.equal(sanitizeNextPath("/forgot-password"), null);
  assert.equal(sanitizeNextPath("/unapproved-path"), null);
});

test("normalizeRegisterRole never grants privileged roles from URL params", () => {
  assert.equal(normalizeRegisterRole("teacher"), "teacher");
  assert.equal(normalizeRegisterRole("TEACHER"), "teacher");
  assert.equal(normalizeRegisterRole("student"), "student");
  assert.equal(normalizeRegisterRole("admin"), "student");
  assert.equal(normalizeRegisterRole("superuser"), "student");
  assert.equal(normalizeRegisterRole(null), "student");
});

test("resolvePostAuthDestination preserves student checkout redirect and blocks role mismatch", () => {
  assert.equal(resolvePostAuthDestination("student", "/checkout/oop-d33p", "/dashboard"), "/checkout/oop-d33p");
  assert.equal(resolvePostAuthDestination("teacher", "/checkout/oop-d33p", "/teacher"), "/teacher");
  assert.equal(resolvePostAuthDestination("admin", "/admin/orders", "/admin"), "/admin/orders");
  assert.equal(resolvePostAuthDestination("student", "/admin/orders", "/dashboard"), "/dashboard");
  assert.equal(canRoleAccessPath("student", "/checkout/oop-d33p"), true);
  assert.equal(canRoleAccessPath("teacher", "/checkout/oop-d33p"), false);
});

test("buildAuthUrl preserves next and role cleanly", () => {
  assert.equal(
    buildAuthUrl("/register", { role: "student", next: "/checkout/oop-d33p" }),
    "/register?role=student&next=%2Fcheckout%2Foop-d33p",
  );
  assert.equal(
    buildAuthUrl("/register", { role: "teacher" }),
    "/register?role=teacher",
  );
  assert.equal(
    buildAuthUrl("/verify-email", { target: "a@b.com", channel: "email", kind: "email", next: "/checkout/oop-d33p" }),
    "/verify-email?next=%2Fcheckout%2Foop-d33p&target=a%40b.com&channel=email&kind=email",
  );
  assert.equal(buildAuthUrl("/login", { next: "https://evil.com" }), "/login");
});

test("getCoursePurchaseEligibility blocks empty and unpublished courses", () => {
  const emptyPaid = getCoursePurchaseEligibility({
    status: "published",
    price: 120,
    lessons_count: 0,
    total_minutes: 0,
    sections: [
      { id: "s1", course_id: "c1", title: "التفاضل", position: 0, lessons: [] },
      { id: "s2", course_id: "c1", title: "قسم 2", position: 1, lessons: [] },
    ],
  });
  assert.equal(emptyPaid.eligible, false);
  assert.equal(emptyPaid.reason, "empty_course");
  assert.equal(emptyPaid.shortLabel, "قريبًا");
  assert.equal(emptyPaid.nonEmptySectionsCount, 0);

  const unpublished = getCoursePurchaseEligibility({
    status: "draft",
    price: 120,
    lessons_count: 3,
  });
  assert.equal(unpublished.eligible, false);
  assert.equal(unpublished.reason, "unpublished");

  const populated = getCoursePurchaseEligibility({
    status: "published",
    price: 120,
    lessons_count: 1,
    total_minutes: 30,
    sections: [
      {
        id: "s1",
        course_id: "c1",
        title: "المقدمة",
        position: 0,
        lessons: [
          {
            id: "l1",
            course_id: "c1",
            section_id: "s1",
            title: "الدرس الأول",
            type: "video",
            duration_seconds: 1800,
            is_free_preview: true,
            position: 0,
          },
        ],
      },
    ],
  });
  assert.equal(populated.eligible, true);
  assert.equal(populated.videoCount, 1);
  assert.equal(populated.pdfCount, 0);
  assert.equal(populated.previewCount, 1);
});

test("getCourseBenefitItems only reports actual course content", () => {
  const emptyBenefits = getCourseBenefitItems({ sections: [], total_minutes: 0 });
  assert.deepEqual(emptyBenefits, []);

  const videoOnlyBenefits = getCourseBenefitItems({
    total_minutes: 45,
    sections: [
      {
        id: "s1",
        course_id: "c1",
        title: "الأساسيات",
        position: 0,
        lessons: [
          {
            id: "l1",
            course_id: "c1",
            section_id: "s1",
            title: "مقدمة",
            type: "video",
            duration_seconds: 2700,
            is_free_preview: false,
            position: 0,
          },
        ],
      },
    ],
  });
  assert.equal(videoOnlyBenefits.some((b) => b.includes("PDF")), false);
  assert.equal(videoOnlyBenefits.some((b) => b.includes("فيديو")), true);
  assert.equal(videoOnlyBenefits.some((b) => b.includes("مدة")), true);
});

test("getCourseQualityIssues flags empty courses and incomplete metadata", () => {
  const issues = getCourseQualityIssues({
    description: "oop",
    thumbnail_url: "",
    sections: [{ title: "التفاضل", lessons: [] }],
    teacherName: "yousef_1234",
  });
  const codes = new Set(issues.map((i) => i.code));
  assert.equal(codes.has("no_lessons"), true);
  assert.equal(codes.has("empty_sections"), true);
  assert.equal(codes.has("short_description"), true);
  assert.equal(codes.has("missing_thumbnail"), true);
  assert.equal(codes.has("suspicious_instructor_name"), true);
  assert.equal(issues.some((i) => i.severity === "blocker"), true);
});

test("Arabic pluralization and formatting helpers", () => {
  assert.equal(formatSectionsCount(2), "قسمان");
  assert.equal(formatLessonsCount(0), "لا توجد دروس متاحة");
  assert.equal(formatLessonsCount(1), "درس واحد");
  assert.equal(formatLessonsCount(2), "درسان");
  assert.equal(formatCoursesCount(1), "كورس واحد");
  assert.equal(formatCoursesCount(2), "كورسان");
  assert.equal(formatMinutes(0), "غير محددة");
  assert.equal(formatMinutes(60), "ساعة واحدة");
  assert.equal(formatMinutes(120), "ساعتان");
  assert.equal(formatPrice(0), "مجاني");
  assert.match(formatPrice(120), /ج\.م$/);
  assert.equal(looksLikeEmailHandle("user@example.com"), true);
  assert.equal(looksLikeEmailHandle("ahmed_123"), true);
  assert.equal(looksLikeEmailHandle("emarayoussef91+teacher"), true);
  assert.equal(looksLikeEmailHandle("أحمد محمود"), false);
  assert.equal(formatInstructorName("user@example.com"), "مدرس معتمد في أُفُق");
  assert.equal(formatInstructorName("emarayoussef91+teacher"), "مدرس معتمد في أُفُق");
  assert.equal(formatInstructorName("أحمد محمود"), "أحمد محمود");
});

test("site-url never emits localhost in production metadata", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const prevVercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  try {
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;

    assert.equal(getSiteUrl(), "https://ufuq-delta.vercel.app");
    assert.equal(absoluteUrl("/og.png"), "https://ufuq-delta.vercel.app/og.png");
    assert.equal(resolveOgImageUrl("http://localhost:3000/og.png"), "https://ufuq-delta.vercel.app/og.png");
    assert.equal(
      resolveOgImageUrl("https://cdn.example.com/thumb.jpg"),
      "https://cdn.example.com/thumb.jpg",
    );
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
    if (prevVercelProd === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    else process.env.VERCEL_PROJECT_PRODUCTION_URL = prevVercelProd;
  }
});
