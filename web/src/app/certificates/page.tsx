import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getMyCertificates } from "@/lib/services/certificates";
import {
  certificateStatus,
  certificateStatusLabel,
  eligibilityProgressText,
  eligibilityReasonLabel,
  formatCertificateDate,
} from "@/lib/utils/certificate-utils";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import ClaimCertificateButton from "@/components/learning/ClaimCertificateButton";

export default async function CertificatesPage() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=/certificates");

  const realMode = isSupabaseConfigured() && !session.isDemo;
  const rows = realMode ? await getMyCertificates() : [];

  const issued = rows.filter((r) => r.certificate && !r.certificate.revoked_at);
  const revoked = rows.filter((r) => r.certificate && r.certificate.revoked_at);
  const claimable = rows.filter((r) => !r.certificate && r.eligibility?.eligible);
  const inProgress = rows.filter((r) => !r.certificate && !r.eligibility?.eligible);

  return (
    <div className="bg-uf-canvas">
      <section className="uf-band uf-grid-overlay relative overflow-hidden">
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <nav
            aria-label="مسار التصفح"
            className="flex items-center gap-2 text-xs font-semibold text-[#a9b8d0]"
          >
            <Link href="/" className="rounded transition-colors hover:text-white">
              الرئيسية
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/dashboard" className="rounded transition-colors hover:text-white">
              لوحة التحكم
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-white">شهاداتي</span>
          </nav>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[clamp(1.7rem,3.6vw,2.4rem)] font-extrabold leading-[1.3] tracking-[-.01em] text-white">
                🎓 شهاداتي
              </h1>
              <p className="mt-2 max-w-2xl text-sm font-medium leading-[1.85] text-[#b6c5db]">
                شهادات إتمام معتمدة باسمك واسم الكورس والمدرس، برقم تسلسلي فريد و QR للتحقق. أول ما
                تستوفي شروط الكورس تطلع الشهادة تلقائيًا وتقدر تحمّلها PDF أو تطبعها أو تشارك رابط
                التحقق.
              </p>
            </div>
            <Link
              href="/dashboard"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-white/20 bg-white/[0.07] px-4 text-xs font-extrabold text-[#dbe6fa] backdrop-blur transition-colors hover:border-white/40 hover:bg-white/[0.14] hover:text-white"
            >
              ← لوحة الطالب
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {!realMode && (
          <div className="rounded-uf-xl border border-uf-brand/25 bg-uf-brand-soft/60 p-6 text-center">
            <div className="text-4xl">🎓</div>
            <h2 className="mt-2 text-lg font-black text-uf-ink">
              الشهادات جاهزة بعد ربط قاعدة البيانات
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-7 text-uf-ink-2">
              {session.isDemo
                ? "أنت في الوضع التجريبي — سجّل الدخول بحساب حقيقي بعد ربط Supabase عشان تشوف شهاداتك وتستلمها."
                : "اربط مشروع Supabase وشغّل ملف patch_full_platform.sql لتفعيل إصدار الشهادات والتحقق منها."}
            </p>
          </div>
        )}

        {realMode && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-uf-xl border border-uf-teal/30 bg-uf-teal-soft/60 p-4">
                <div className="text-xs font-bold text-uf-teal-ink">شهادات سارية</div>
                <div className="mt-1 text-2xl font-black text-uf-teal-ink">{issued.length}</div>
              </div>
              <div className="rounded-uf-xl border border-uf-brand/25 bg-uf-brand-soft/60 p-4">
                <div className="text-xs font-bold text-uf-brand-ink">جاهزة للاستلام</div>
                <div className="mt-1 text-2xl font-black text-uf-brand-ink">{claimable.length}</div>
              </div>
              <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
                <div className="text-xs font-bold text-uf-ink-3">قيد الاستكمال</div>
                <div className="mt-1 text-2xl font-black text-uf-ink-2">{inProgress.length}</div>
              </div>
            </div>

            {/* جاهزة للاستلام */}
            {claimable.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-black text-uf-ink">✨ شهادات جاهزة تستلمها دلوقتي</h2>
                {claimable.map((r) => (
                  <div
                    key={r.course_id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-uf-xl border border-uf-brand/25 bg-gradient-to-l from-uf-brand-soft/70 to-uf-surface p-5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-black text-uf-ink">{r.course_title}</div>
                      <div className="mt-1 text-xs font-semibold text-uf-ink-3">
                        المدرس: {r.teacher_name ?? "مدرس معتمد"}
                      </div>
                      <div className="mt-1 text-xs font-bold text-uf-teal-ink">
                        ✅ استوفيت كل شروط الشهادة{" "}
                        {eligibilityProgressText(r.eligibility)
                          ? `— ${eligibilityProgressText(r.eligibility)}`
                          : ""}
                      </div>
                    </div>
                    <ClaimCertificateButton courseId={r.course_id} />
                  </div>
                ))}
              </section>
            )}

            {/* الشهادات الصادرة */}
            <section className="space-y-3">
              <h2 className="text-base font-black text-uf-ink">📜 شهاداتي الصادرة</h2>
              {issued.length === 0 && revoked.length === 0 ? (
                <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-8 text-center text-sm text-uf-ink-3">
                  لسه مفيش شهادات صادرة — كمّل دروس الكورس وهتلاقي شهادتك هنا أول ما تستوفي الشروط.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {[...issued, ...revoked].map((r) => {
                    const cert = r.certificate;
                    if (!cert) return null;
                    const st = certificateStatus(cert);
                    return (
                      <div
                        key={cert.id}
                        className={`rounded-uf-xl border p-5 ${
                          st === "valid"
                            ? "border-uf-teal/30 bg-uf-surface"
                            : "border-uf-danger/25 bg-uf-danger-soft/40"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-black text-uf-ink">{r.course_title}</div>
                            <div className="mt-0.5 text-xs font-semibold text-uf-ink-3">
                              المدرس: {r.teacher_name ?? "مدرس معتمد"}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                              st === "valid"
                                ? "bg-uf-teal-soft text-uf-teal-ink"
                                : "bg-uf-danger-soft text-uf-danger"
                            }`}
                          >
                            {certificateStatusLabel(cert)}
                          </span>
                        </div>
                        <div className="mt-3 rounded-xl border border-uf-border bg-uf-surface-muted px-3.5 py-2.5 text-xs font-semibold text-uf-ink-2">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>
                              رقم الشهادة:{" "}
                              <b className="font-mono text-uf-ink" dir="ltr">
                                {cert.certificate_number}
                              </b>
                            </span>
                            <span>تاريخ الإصدار: {formatCertificateDate(cert.issued_at)}</span>
                          </div>
                          {cert.revoked_at && (
                            <div className="mt-1.5 font-bold text-uf-danger">
                              ملغاة بتاريخ {formatCertificateDate(cert.revoked_at)}
                              {cert.revoke_reason ? ` — السبب: ${cert.revoke_reason}` : ""}
                            </div>
                          )}
                        </div>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <Link
                            href={`/certificates/${cert.id}`}
                            className="btn-primary rounded-xl px-4 py-2 text-xs font-extrabold"
                          >
                            عرض / تحميل PDF
                          </Link>
                          <Link
                            href={`/verify/${encodeURIComponent(cert.verification_code)}`}
                            className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                          >
                            🔗 رابط التحقق
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* قيد الاستكمال */}
            {inProgress.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-black text-uf-ink">📈 كورسات قيد الاستكمال</h2>
                <div className="overflow-hidden rounded-uf-xl border border-uf-border bg-uf-surface">
                  <ul className="divide-y divide-uf-border">
                    {inProgress.map((r) => {
                      const pct =
                        typeof r.eligibility?.percent === "number"
                          ? Math.max(0, Math.min(100, Math.round(r.eligibility.percent)))
                          : 0;
                      return (
                        <li
                          key={r.course_id}
                          className="flex flex-wrap items-center justify-between gap-3 p-4"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-extrabold text-uf-ink">
                              {r.course_title}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-uf-ink-3">
                              {eligibilityReasonLabel(r.eligibility?.reason)}
                              {eligibilityProgressText(r.eligibility)
                                ? ` • ${eligibilityProgressText(r.eligibility)}`
                                : ""}
                            </div>
                            <div className="mt-2 h-2 w-full max-w-sm overflow-hidden rounded-full bg-uf-surface-muted">
                              <div
                                className="h-full rounded-full bg-gradient-to-l from-[#21b8a6] to-uf-teal"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-uf-brand-ink">{pct}%</span>
                            <Link
                              href={`/learn/${r.course_id}`}
                              className="rounded-xl border border-uf-border px-3.5 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                            >
                              كمّل الكورس →
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            )}

            {rows.length === 0 && (
              <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center">
                <div className="text-4xl">🎓</div>
                <h2 className="mt-2 text-lg font-black text-uf-ink">لسه مشترك في أي كورس</h2>
                <p className="mt-1 text-sm text-uf-ink-3">
                  اشترك في كورس وكمّل دروسه عشان تحصل على شهادة الإتمام.
                </p>
                <Link
                  href="/courses"
                  className="btn-primary mt-4 inline-block rounded-xl px-5 py-2.5 text-xs font-extrabold"
                >
                  استكشف الكورسات
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
