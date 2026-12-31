import { formatNumber } from "@/lib/utils/format";
import type { DistributionBucket } from "@/lib/utils/report-utils";

// ============================================================
//  مكوّنات مشتركة بين تقارير الامتحان / الواجب / الكورس
//  (بدون وسوم header/footer/nav/aside جوه ورقة التقرير عشان قواعد الطباعة
//   اللي بتخفي عناصر الموقع مش تخفي حاجة من التقرير نفسه)
// ============================================================

export type HeaderChip = {
  label: string;
  tone?: "indigo" | "green" | "amber" | "rose";
};

export function ReportHeader({
  kicker,
  title,
  subtitle,
  chips = [],
  isDraft,
  draftLabel,
  finalLabel,
  meta,
  audience,
}: {
  kicker: string;
  title: string;
  subtitle?: string | null;
  chips?: HeaderChip[];
  isDraft: boolean;
  draftLabel: string;
  finalLabel: string;
  meta: Array<{ label: string; value: string }>;
  audience: string;
}) {
  return (
    <div className="rpt-head">
      <div className="rpt-head-main">
        <div className="rpt-brand">
          <span className="rpt-brand-mark" aria-hidden="true">
            أُ
          </span>
          <div>
            <div className="rpt-brand-name">أُفُق — منصة تعليمية</div>
            <div className="rpt-brand-sub">تقارير الأداء والدرجات للمدرس والإدارة</div>
          </div>
        </div>
        <div className="rpt-head-title">
          <div className="rpt-kicker">{kicker}</div>
          <h1 className="rpt-title">{title}</h1>
          {subtitle && <p className="rpt-subtitle">{subtitle}</p>}
          {chips.length > 0 && (
            <div className="rpt-chips">
              {chips.map((chip, i) => (
                <span key={i} className={`rpt-chip${chip.tone ? ` rpt-chip-${chip.tone}` : ""}`}>
                  {chip.label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="rpt-head-side">
        <span className="rpt-secret">🔒 سري — {audience}</span>
        <span className={`rpt-stamp ${isDraft ? "rpt-stamp-draft" : "rpt-stamp-final"}`}>
          {isDraft ? draftLabel : finalLabel}
        </span>
        <div className="rpt-head-meta">
          {meta.map((item, i) => (
            <div key={i}>
              {item.label}: <b>{item.value}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export type KpiTone = "indigo" | "green" | "amber" | "rose" | "slate";

export function KpiGrid({
  items,
}: {
  items: Array<{ label: string; value: string; sub?: string; tone?: KpiTone }>;
}) {
  return (
    <div className="rpt-kpis">
      {items.map((item, i) => (
        <div key={i} className={`rpt-kpi${item.tone ? ` is-${item.tone}` : ""}`}>
          <div className="rpt-kpi-label">{item.label}</div>
          <div className="rpt-kpi-value">{item.value}</div>
          {item.sub && <div className="rpt-kpi-sub">{item.sub}</div>}
        </div>
      ))}
    </div>
  );
}

export function DistributionBars({ buckets }: { buckets: DistributionBucket[] }) {
  const total = buckets.reduce((sum, b) => sum + b.count, 0);
  const max = Math.max(1, ...buckets.map((b) => b.count));
  return (
    <div className="rpt-card">
      {buckets.map((b, i) => {
        const share = total > 0 ? (b.count / total) * 100 : 0;
        const width = total > 0 && b.count > 0 ? Math.max(4, Math.round((b.count / max) * 100)) : 0;
        return (
          <div key={b.key} className="rpt-dist-row">
            <div className="rpt-dist-label">{b.label}</div>
            <div className="rpt-dist-track" aria-hidden="true">
              <div className={`rpt-dist-fill c${i}`} style={{ width: `${width}%` }} />
            </div>
            <div className="rpt-dist-count">
              {formatNumber(b.count)} طالب{" "}
              <span>({total > 0 ? `${formatNumber(Math.round(share * 10) / 10)}%` : "0%"})</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ReportBanner({
  tone,
  children,
}: {
  tone: "amber" | "rose" | "green" | "slate";
  children: React.ReactNode;
}) {
  return (
    <div className={`rpt-banner rpt-banner-${tone}`} role="note">
      {children}
    </div>
  );
}

export function ReportSection({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string | null;
  children: React.ReactNode;
}) {
  return (
    <section className="rpt-section">
      <div className="rpt-section-head">
        <h2 className="rpt-section-title">{title}</h2>
        {sub && <span className="rpt-section-sub">{sub}</span>}
      </div>
      {children}
    </section>
  );
}

export function EmptyBox({ children }: { children: React.ReactNode }) {
  return <div className="rpt-empty">{children}</div>;
}

export function ReportFooter({ notes }: { notes: string[] }) {
  return (
    <div className="rpt-footer">
      {notes.map((note, i) => (
        <span key={i}>{note}</span>
      ))}
    </div>
  );
}
