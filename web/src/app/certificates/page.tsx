import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getMyCertificates } from "@/lib/certificates";
import {
  certificateStatus,
  certificateStatusLabel,
  eligibilityProgressText,
  eligibilityReasonLabel,
  formatCertificateDate,
} from "@/lib/certificate-utils";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import ClaimCertificateButton from "@/components/ClaimCertificateButton";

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
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-brand">أُفُق • مركز الإنجازات</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">🎓 شهاداتي</h1>
          <p className="mt-1.5 max-w-2xl text-sm font-semibold leading-7 text-slate-500">
            شهادات إتمام معتمدة باسمك واسم الكورس والمدرس، برقم تسلسلي فريد و QR للتحقق. أول ما تستوفي شروط الكورس تطلع
            الشهادة تلقائيًا وتقدر تحمّلها PDF أو تطبعها أو تشارك رابط التحقق.
          </p>
        </div>
        <Link
          href="/dashboard"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
        >
          ← لوحة الطالب
        </Link>
      </div>

      {!realMode && (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-6 text-center">
          <div className="text-4xl">🎓</div>
          <h2 className="mt-2 text-lg font-black text-slate-900">الشهادات جاهزة بعد ربط قاعدة البيانات</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm font-semibold leading-7 text-slate-600">
            {session.isDemo
              ? "أنت في الوضع التجريبي — سجّل الدخول بحساب حقيقي بعد ربط Supabase عشان تشوف شهاداتك وتستلمها."
              : "اربط مشروع Supabase وشغّل ملف patch_full_platform.sql لتفعيل إصدار الشهادات والتحقق منها."}
          </p>
        </div>
      )}

      {realMode && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="text-xs font-bold text-emerald-700">شهادات سارية</div>
              <div className="mt-1 text-2xl font-black text-emerald-700">{issued.length}</div>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
              <div className="text-xs font-bold text-brand">جاهزة للاستلام</div>
              <div className="mt-1 text-2xl font-black text-brand">{claimable.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-bold text-slate-500">قيد الاستكمال</div>
              <div className="mt-1 text-2xl font-black text-slate-700">{inProgress.length}</div>
            </div>
          </div>

          {/* جاهزة للاستلام */}
          {claimable.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-black text-slate-900">✨ شهادات جاهزة تستلمها دلوقتي</h2>
              {claimable.map((r) => (
                <div
                  key={r.course_id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-l from-indigo-50/70 to-white p-5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-slate-900">{r.course_title}</div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      المدرس: {r.teacher_name ?? "مدرس معتمد"}
                    </div>
                    <div className="mt-1 text-xs font-bold text-emerald-700">
                      ✅ استوفيت كل شروط الشهادة {eligibilityProgressText(r.eligibility) ? `— ${eligibilityProgressText(r.eligibility)}` : ""}
                    </div>
                  </div>
                  <ClaimCertificateButton courseId={r.course_id} />
                </div>
              ))}
            </section>
          )}

          {/* الشهادات الصادرة */}
          <section className="space-y-3">
            <h2 className="text-base font-black text-slate-900">📜 شهاداتي الصادرة</h2>
            {issued.length === 0 && revoked.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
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
                      className={`rounded-2xl border p-5 ${
                        st === "valid" ? "border-emerald-200 bg-white" : "border-rose-200 bg-rose-50/40"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900">{r.course_title}</div>
                          <div className="mt-0.5 text-xs font-semibold text-slate-500">
                            المدرس: {r.teacher_name ?? "مدرس معتمد"}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${
                            st === "valid" ? "bg-emerald-50 text-emerald-700" : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {certificateStatusLabel(cert)}
                        </span>
                      </div>
                      <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600">
                        <div className="flex flex-wrap justify-between gap-2">
                          <span>
                            رقم الشهادة:{" "}
                            <b className="font-mono text-slate-800" dir="ltr">
                              {cert.certificate_number}
                            </b>
                          </span>
                          <span>تاريخ الإصدار: {formatCertificateDate(cert.issued_at)}</span>
                        </div>
                        {cert.revoked_at && (
                          <div className="mt-1.5 font-bold text-rose-600">
                            ملغاة بتاريخ {formatCertificateDate(cert.revoked_at)}
                            {cert.revoke_reason ? ` — السبب: ${cert.revoke_reason}` : ""}
                          </div>
                        )}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Link
                          href={`/certificates/${cert.id}`}
                          className="rounded-xl bg-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-dark"
                        >
                          عرض / تحميل PDF
                        </Link>
                        <Link
                          href={`/verify/${encodeURIComponent(cert.verification_code)}`}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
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
              <h2 className="text-base font-black text-slate-900">📈 كورسات قيد الاستكمال</h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <ul className="divide-y divide-slate-100">
                  {inProgress.map((r) => {
                    const pct =
                      typeof r.eligibility?.percent === "number"
                        ? Math.max(0, Math.min(100, Math.round(r.eligibility.percent)))
                        : 0;
                    return (
                      <li key={r.course_id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-extrabold text-slate-900">{r.course_title}</div>
                          <div className="mt-1 text-xs font-semibold text-slate-500">
                            {eligibilityReasonLabel(r.eligibility?.reason)}
                            {eligibilityProgressText(r.eligibility) ? ` • ${eligibilityProgressText(r.eligibility)}` : ""}
                          </div>
                          <div className="mt-2 h-2 w-full max-w-sm overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-brand">{pct}%</span>
                          <Link
                            href={`/learn/${r.course_id}`}
                            className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-extrabold text-slate-600 hover:border-brand hover:text-brand"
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
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="text-4xl">🎓</div>
              <h2 className="mt-2 text-lg font-black text-slate-900">لسه مشترك في أي كورس</h2>
              <p className="mt-1 text-sm text-slate-500">اشترك في كورس وكمّل دروسه عشان تحصل على شهادة الإتمام.</p>
              <Link
                href="/courses"
                className="mt-4 inline-block rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
              >
                استكشف الكورسات
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
