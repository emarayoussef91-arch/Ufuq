import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getCertificateDetail, makeQrDataUrl } from "@/lib/services/certificates";
import { buildVerifyPath, formatCertificateDate } from "@/lib/utils/certificate-utils";
import { absoluteUrl } from "@/lib/utils/site-url";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import PrintButton from "@/components/shared/PrintButton";

type Params = Promise<{ id: string }>;
type Search = Promise<{ lang?: string }>;

export default async function CertificateDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect(`/login?next=/certificates/${id}`);

  const realMode = isSupabaseConfigured() && !session.isDemo;
  const detail = realMode ? await getCertificateDetail(id) : null;

  const topBack = (
    <Link href="/certificates" className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink">
      ← كل شهاداتي
    </Link>
  );

  if (!detail) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        {topBack}
        <div className="mt-6 text-5xl">{realMode ? "🔒" : "🎓"}</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">
          {realMode ? "الشهادة مش متاحة" : "الشهادات جاهزة بعد ربط قاعدة البيانات"}
        </h1>
        <p className="mt-2 text-sm font-semibold leading-7 text-uf-ink-3">
          {realMode
            ? "الشهادة دي مش موجودة أو مش تابعة لحسابك. لو انت صاحب الشهادة تأكد إنك مسجّل بنفس الحساب اللي استلمها بيه."
            : "الشهادات بتتفعّل بعد ربط Supabase وتشغيل patch_full_platform.sql — سجّل الدخول بحساب حقيقي عشان تشوف شهادتك."}
        </p>
        <Link
          href="/certificates"
          className="mt-5 inline-block rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
        >
          صفحة الشهادات
        </Link>
      </div>
    );
  }

  const lang: "ar" | "en" =
    sp.lang === "en" ? "en" : sp.lang === "ar" ? "ar" : detail.language === "en" ? "en" : "ar";
  const isEn = lang === "en";
  const dir = isEn ? "ltr" : "rtl";
  const otherLang = isEn ? "ar" : "en";
  const verifyUrl = absoluteUrl(buildVerifyPath(detail.verification_code));
  const verifyPath = buildVerifyPath(detail.verification_code);
  const qr = await makeQrDataUrl(verifyUrl);
  const revoked = Boolean(detail.revoked_at);

  const issuedAr = formatCertificateDate(detail.issued_at, "ar");
  const issuedEn = formatCertificateDate(detail.issued_at, "en");

  const t = isEn
    ? {
        org: "UFUQ Learning Platform",
        orgOther: "منصة أُفُق التعليمية",
        title: "Certificate of Completion",
        titleOther: "شهادة إتمام",
        certify: "This is to certify that",
        certifyOther: "تشهد منصة أُفُق بأن",
        courseLabel: "has successfully completed the course",
        courseLabelOther: "قد أتمّ بنجاح متطلبات الكورس",
        teacherLabel: "Under the supervision of",
        teacherLabelOther: "بإشراف المدرس",
        dateLabel: "Issue Date",
        numberLabel: "Certificate No.",
        verifyLabel: "Scan to verify",
        verifyOther: "امسح الكود للتحقق",
        sealTop: "CERTIFIED",
        sealBottom: "أُفُق",
        footer: "Verify this certificate online at",
        footerOther: "تحقق من صحة الشهادة أونلاين على",
        print: "🖨️ Print / Save as PDF",
        back: "← All my certificates",
      }
    : {
        org: "منصة أُفُق التعليمية",
        orgOther: "UFUQ Learning Platform",
        title: "شهادة إتمام",
        titleOther: "Certificate of Completion",
        certify: "تشهد منصة أُفُق بأن",
        certifyOther: "This is to certify that",
        courseLabel: "قد أتمّ بنجاح متطلبات الكورس",
        courseLabelOther: "has successfully completed the course",
        teacherLabel: "بإشراف المدرس",
        teacherLabelOther: "Under the supervision of",
        dateLabel: "تاريخ الإصدار",
        numberLabel: "رقم الشهادة",
        verifyLabel: "امسح الكود للتحقق",
        verifyOther: "Scan to verify",
        sealTop: "معتمدة",
        sealBottom: "أُفُق",
        footer: "تحقق من صحة الشهادة أونلاين على",
        footerOther: "Verify this certificate online at",
        print: "🖨️ طباعة / تحميل PDF",
        back: "← كل شهاداتي",
      };

  const otherLangHref = `/certificates/${detail.id}?lang=${otherLang}`;

  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 6mm; }
          html, body { background: #ffffff !important; }
          header, footer, .no-print { display: none !important; }
          main { padding: 0 !important; }
          .cert-print-area {
            box-shadow: none !important;
            margin: 0 auto !important;
            max-width: 100% !important;
            width: 100% !important;
            break-inside: avoid;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      {/* شريط الأدوات (مخفي في الطباعة) */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/certificates"
          className="text-xs font-bold text-uf-ink-3 hover:text-uf-brand-ink"
        >
          {t.back}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={otherLangHref}
            className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
          >
            🌐 {isEn ? "العربية" : "English"}
          </Link>
          <Link
            href={verifyPath}
            className="rounded-xl border border-uf-border bg-uf-surface px-4 py-2 text-xs font-extrabold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
          >
            🔗 صفحة التحقق
          </Link>
          <PrintButton label={t.print} />
        </div>
      </div>

      {revoked && (
        <div className="no-print mb-5 rounded-uf-xl border border-uf-danger/25 bg-uf-danger-soft px-5 py-4 text-sm font-bold text-uf-danger">
          ⚠️ هذه الشهادة تم إلغاؤها
          {detail.revoked_at ? ` بتاريخ ${formatCertificateDate(detail.revoked_at, "ar")}` : ""}
          {detail.revoke_reason ? ` — السبب: ${detail.revoke_reason}` : ""}. رابط التحقق هيوضح إنها
          ملغاة.
        </div>
      )}

      <p className="no-print mb-4 text-center text-[11px] font-semibold text-uf-ink-3">
        💡 للحصول على نسخة PDF: اضغط «{t.print}» ثم اختر «حفظ كـ PDF / Save as PDF» من نافذة الطباعة
        (يفضّل اتجاه أفقي).
      </p>

      {/* الشهادة */}
      <div
        dir={dir}
        className="cert-print-area relative mx-auto w-full max-w-5xl overflow-hidden rounded-[28px] border-[10px] border-double border-uf-navy-950/85 bg-white px-5 py-8 text-uf-navy-950 shadow-uf-lg sm:px-12 sm:py-10"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 12%, rgba(79,70,229,0.08), transparent 32%), radial-gradient(circle at 88% 88%, rgba(217,119,6,0.09), transparent 34%), linear-gradient(135deg, #ffffff 0%, #f8fafc 55%, #eef2ff 100%)",
        }}
      >
        {/* إطار داخلي مزخرف */}
        <div className="pointer-events-none absolute inset-3 rounded-[18px] border border-uf-gold/40" />
        <div className="pointer-events-none absolute inset-4 rounded-[16px] border border-dashed border-uf-navy-900/20" />
        <div className="pointer-events-none absolute right-0 top-0 h-24 w-24 rounded-bl-full bg-uf-navy-900/90" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-24 w-24 rounded-tr-full bg-uf-navy-900/90" />
        <div className="pointer-events-none absolute right-0 top-0 h-24 w-24 rounded-bl-full bg-[radial-gradient(circle_at_100%_0%,rgba(245,158,11,0.55),transparent_62%)]" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-24 w-24 rounded-tr-full bg-[radial-gradient(circle_at_0%_100%,rgba(245,158,11,0.55),transparent_62%)]" />

        {revoked && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
            <span className="rotate-[-18deg] rounded-uf-xl border-4 border-uf-danger/70 px-8 py-3 text-4xl font-black tracking-widest text-uf-danger/60 sm:text-6xl">
              {isEn ? "REVOKED" : "ملغاة"} / REVOKED
            </span>
          </div>
        )}

        <div className="relative z-10">
          {/* الهيدر */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-11 w-11 place-items-center rounded-uf-xl bg-gradient-to-br from-uf-brand to-uf-teal text-xl font-black text-white shadow-uf-md">
                أ
              </span>
              <div className="leading-tight">
                <div className="text-base font-black text-uf-navy-950">{t.org}</div>
                <div className="text-[10px] font-bold tracking-wide text-uf-navy-800/70">
                  {t.orgOther}
                </div>
              </div>
            </div>
            <div className="rounded-full border border-uf-gold/60 bg-uf-gold-soft px-3.5 py-1 text-[10px] font-black tracking-[0.18em] text-uf-warning">
              UFUQ • {isEn ? "OFFICIAL CERTIFICATE" : "شهادة معتمدة"}
            </div>
          </div>

          {/* العنوان */}
          <div className="mt-6 text-center">
            <div className="text-[11px] font-extrabold tracking-[0.3em] text-uf-warning">
              {isEn ? "CERTIFICATE OF COMPLETION" : "CERTIFICATE OF COMPLETION"}
            </div>
            <h1 className="mt-1.5 text-4xl font-black leading-tight text-uf-navy-950 sm:text-5xl">
              {t.title}
            </h1>
            <div className="mt-1 text-sm font-bold text-uf-navy-800/70">{t.titleOther}</div>
            <div className="mx-auto mt-3 flex items-center justify-center gap-2">
              <span className="h-px w-16 bg-uf-gold/70" />
              <span className="text-uf-warning">✦</span>
              <span className="h-px w-16 bg-uf-gold/70" />
            </div>
          </div>

          {/* الجسم */}
          <div className="mt-5 text-center">
            <p className="text-xs font-bold text-uf-navy-800/70">
              {t.certify}{" "}
              <span className="font-semibold text-uf-navy-800/70">— {t.certifyOther}</span>
            </p>
            <div className="mx-auto mt-2 inline-block border-b-2 border-uf-gold/60 px-6 pb-1.5">
              <div className="text-3xl font-black leading-tight text-uf-navy-950 sm:text-4xl">
                {detail.student_name}
              </div>
            </div>

            <p className="mt-4 text-xs font-bold text-uf-navy-800/70">
              {t.courseLabel}{" "}
              <span className="font-semibold text-uf-navy-800/70">— {t.courseLabelOther}</span>
            </p>
            <div className="mx-auto mt-1.5 max-w-3xl text-2xl font-black leading-snug text-uf-brand-ink sm:text-3xl">
              {detail.course_title}
            </div>

            <p className="mt-3 text-xs font-bold text-uf-navy-800/70">
              {t.teacherLabel}{" "}
              <span className="font-semibold text-uf-navy-800/70">— {t.teacherLabelOther}</span>
            </p>
            <div className="mt-0.5 text-lg font-extrabold text-uf-navy-950">
              {detail.teacher_name}
            </div>
          </div>

          {/* الفوتر: التاريخ + QR + الختم */}
          <div className="mt-7 grid items-end gap-5 sm:grid-cols-3">
            <div className="text-center sm:text-start">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-uf-navy-800/70">
                {t.dateLabel}
              </div>
              <div className="mt-0.5 text-sm font-black text-uf-navy-950">
                {isEn ? issuedEn : issuedAr}
              </div>
              <div className="text-[11px] font-semibold text-uf-navy-800/70">
                {isEn ? issuedAr : issuedEn}
              </div>
              <div className="mt-2.5 text-[10px] font-extrabold uppercase tracking-wider text-uf-navy-800/70">
                {t.numberLabel}
              </div>
              <div className="font-mono text-xs font-black text-uf-brand-ink" dir="ltr">
                {detail.certificate_number}
              </div>
            </div>

            <div className="flex flex-col items-center">
              {qr ? (
                <div className="rounded-uf-xl border border-uf-navy-900/15 bg-white p-1.5 shadow-uf-xs">
                  <Image src={qr} alt="QR verification" width={96} height={96} unoptimized />
                </div>
              ) : (
                <div className="grid h-24 w-24 place-items-center rounded-uf-xl border border-dashed border-uf-border text-[10px] font-bold text-uf-navy-800/70">
                  QR / رابط التحقق
                </div>
              )}
              <div className="mt-1.5 text-[10px] font-extrabold text-uf-navy-800">
                {t.verifyLabel}{" "}
                <span className="font-semibold text-uf-navy-800/70">— {t.verifyOther}</span>
              </div>
              <div
                className="max-w-[240px] truncate font-mono text-[9px] font-semibold text-uf-navy-800/70"
                dir="ltr"
                title={verifyUrl}
              >
                {verifyUrl}
              </div>
            </div>

            <div className="flex flex-col items-center sm:items-end">
              <div className="relative grid h-24 w-24 place-items-center rounded-full border-[3px] border-double border-uf-navy-900 bg-gradient-to-br from-uf-brand-soft to-uf-gold-soft text-center shadow-inner">
                <div>
                  <div className="text-[8px] font-black tracking-[0.2em] text-uf-warning">
                    {t.sealTop}
                  </div>
                  <div className="text-2xl font-black leading-none text-uf-brand-ink">
                    {t.sealBottom}
                  </div>
                  <div className="mt-0.5 text-[7px] font-extrabold tracking-wider text-uf-navy-800/70">
                    UFUQ • EST.
                  </div>
                </div>
              </div>
              <div className="mt-1.5 text-[10px] font-bold text-uf-navy-800/70">
                {isEn ? "Official seal — أُفُق" : "الختم الرسمي — أُفُق"}
              </div>
            </div>
          </div>

          {/* سطر التحقق */}
          <div className="mt-5 border-t border-uf-navy-900/10 pt-2.5 text-center text-[10px] font-semibold text-uf-navy-800/70">
            {t.footer}{" "}
            <Link
              href={verifyPath}
              className="font-mono font-bold text-uf-brand-ink underline"
              dir="ltr"
            >
              {verifyUrl}
            </Link>{" "}
            <span className="text-uf-navy-800/70">— {t.footerOther}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
