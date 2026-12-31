import Link from "next/link";
import PrintButton from "@/components/shared/PrintButton";
import { buildReportCss } from "./report-css";

type Props = {
  orientation?: "portrait" | "landscape";
  backHref: string;
  backLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  csvHref: string;
  isDemo: boolean;
  children: React.ReactNode;
};

/**
 * إطار صفحة التقرير: شريط أدوات (رجوع + تصدير Excel + طباعة/PDF) + ستايل الطباعة + ورقة التقرير.
 * كل عناصر التحكم خارج ورقة التقرير ومخفية تلقائيًا وقت الطباعة (no-print / .rpt-toolbar).
 */
export default function ReportShell({
  orientation = "portrait",
  backHref,
  backLabel,
  secondaryHref,
  secondaryLabel,
  csvHref,
  isDemo,
  children,
}: Props) {
  return (
    <div className="rpt-page" dir="rtl">
      <style>{buildReportCss(orientation)}</style>

      <div className="rpt-toolbar">
        <div className="flex flex-wrap items-center gap-3">
          <Link href={backHref} className="rpt-back">
            ← {backLabel}
          </Link>
          {secondaryHref && secondaryLabel && (
            <Link href={secondaryHref} className="rpt-back">
              📊 {secondaryLabel}
            </Link>
          )}
        </div>
        <div className="rpt-toolbar-actions">
          <a href={csvHref} className="rpt-btn" download>
            ⬇️ تصدير Excel (CSV)
          </a>
          <PrintButton className="rpt-btn rpt-btn-primary" label="🖨️ طباعة / حفظ PDF" />
        </div>
      </div>

      <p className="rpt-hint">
        للحصول على PDF: اضغط «طباعة / حفظ PDF» ثم اختر «حفظ كـ PDF» من نافذة الطباعة.{" "}
        {orientation === "landscape"
          ? "التقرير ده بيتطبع بعرض الصفحة (A4 أفقي) عشان المصفوفة تبان كاملة."
          : "التقرير ده بيتطبع على ورق A4 طولي."}
      </p>

      {isDemo && (
        <p className="rpt-demo">
          🧪 وضع تجريبي — البيانات اللي في التقرير ده بيانات تجريبية للعرض فقط، مش طلبة حقيقيين.
        </p>
      )}

      <article className="rpt-doc" dir="rtl" lang="ar">
        {children}
      </article>
    </div>
  );
}
