// ستايل تقارير الدرجات (شاشة + طباعة A4).
// كل الكلاسات بادئتها rpt- عشان متتعارضش مع تايلوند أو مع الوضع الليلي،
// والألوان ثابتة فاتحة عشان الطباعة تطلع أبيض وأسود/ملون بشكل مضمون.

const BASE_CSS = `
.rpt-page { max-width: 1140px; margin: 0 auto; color: #0f172a; }
.rpt-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.rpt-toolbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.rpt-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; border-radius: 12px; padding: 9px 16px; font-size: 12px; font-weight: 800; text-decoration: none; cursor: pointer; line-height: 1.4; font-family: inherit; }
.rpt-btn:hover { border-color: #4f46e5; color: #4338ca; }
.rpt-btn-primary { background: #4f46e5; border-color: #4f46e5; color: #ffffff; }
.rpt-btn-primary:hover { background: #3730a3; border-color: #3730a3; color: #ffffff; }
.rpt-back { font-size: 12px; font-weight: 700; color: #64748b; text-decoration: none; }
.rpt-back:hover { color: #4f46e5; }
.rpt-hint { margin: 0 0 12px; text-align: center; font-size: 11px; font-weight: 600; color: #64748b; }
.rpt-demo { margin-bottom: 12px; border: 1px dashed #a5b4fc; background: #eef2ff; color: #3730a3; border-radius: 12px; padding: 10px 14px; font-size: 12px; font-weight: 700; line-height: 1.8; }

.rpt-doc { background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0; border-radius: 18px; padding: 30px 32px; box-shadow: 0 18px 45px -28px rgba(15, 23, 42, 0.45); font-family: "Cairo", "Tajawal", "Segoe UI", Tahoma, Arial, sans-serif; font-size: 12.5px; line-height: 1.7; }
.rpt-doc *, .rpt-doc *::before, .rpt-doc *::after { box-sizing: border-box; }
.rpt-doc a { color: inherit; text-decoration: none; }
.rpt-doc h1, .rpt-doc h2, .rpt-doc h3, .rpt-doc p { margin: 0; }

/* ---------- الترويسة ---------- */
.rpt-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 16px; border-bottom: 3px solid #312e81; padding-bottom: 14px; }
.rpt-head-main { flex: 1 1 320px; min-width: 0; }
.rpt-brand { display: flex; align-items: center; gap: 10px; }
.rpt-brand-mark { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; background: linear-gradient(135deg, #312e81, #4f46e5); color: #ffffff; font-size: 20px; font-weight: 900; line-height: 1; }
.rpt-brand-name { font-size: 16px; font-weight: 900; color: #1e1b4b; line-height: 1.35; }
.rpt-brand-sub { font-size: 10.5px; font-weight: 700; color: #64748b; }
.rpt-head-title { margin-top: 14px; }
.rpt-kicker { font-size: 11px; font-weight: 800; color: #4f46e5; }
.rpt-title { font-size: 23px; font-weight: 900; color: #0f172a; line-height: 1.4; margin-top: 2px; }
.rpt-subtitle { margin-top: 2px; font-size: 12.5px; font-weight: 700; color: #475569; }
.rpt-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.rpt-chip { display: inline-flex; align-items: center; gap: 4px; border-radius: 8px; padding: 3px 9px; font-size: 10.5px; font-weight: 800; background: #f1f5f9; color: #334155; border: 1px solid #e2e8f0; white-space: nowrap; }
.rpt-chip-indigo { background: #eef2ff; color: #3730a3; border-color: #c7d2fe; }
.rpt-chip-green { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
.rpt-chip-amber { background: #fffbeb; color: #b45309; border-color: #fde68a; }
.rpt-chip-rose { background: #fff1f2; color: #be123c; border-color: #fecdd3; }
.rpt-head-side { display: flex; flex-direction: column; align-items: flex-end; gap: 7px; min-width: 200px; text-align: left; }
.rpt-secret { display: inline-block; border: 1.5px solid #be123c; color: #be123c; background: #fff1f2; border-radius: 999px; padding: 3px 12px; font-size: 10.5px; font-weight: 900; white-space: nowrap; }
.rpt-stamp { display: inline-block; border-radius: 8px; padding: 3px 12px; font-size: 11px; font-weight: 900; white-space: nowrap; }
.rpt-stamp-final { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
.rpt-stamp-draft { background: #fffbeb; color: #b45309; border: 1px dashed #f59e0b; }
.rpt-head-meta { font-size: 11px; font-weight: 700; color: #64748b; line-height: 1.9; text-align: right; direction: rtl; }
.rpt-head-meta b { color: #334155; font-weight: 800; }

/* ---------- تنبيهات ---------- */
.rpt-banner { margin-top: 12px; border-radius: 12px; padding: 9px 14px; font-size: 11.5px; font-weight: 700; line-height: 1.85; border: 1px solid; }
.rpt-banner-amber { background: #fffbeb; border-color: #fcd34d; color: #92400e; }
.rpt-banner-rose { background: #fff1f2; border-color: #fda4af; color: #9f1239; }
.rpt-banner-green { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
.rpt-banner-slate { background: #f8fafc; border-color: #cbd5e1; color: #334155; }

/* ---------- الأقسام ---------- */
.rpt-section { margin-top: 20px; }
.rpt-section-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; margin-bottom: 8px; }
.rpt-section-title { font-size: 14.5px; font-weight: 900; color: #1e1b4b; display: flex; align-items: center; gap: 7px; line-height: 1.6; }
.rpt-section-title::before { content: ""; width: 4px; height: 15px; border-radius: 3px; background: #4f46e5; display: inline-block; flex: none; }
.rpt-section-sub { font-size: 10.5px; font-weight: 700; color: #64748b; line-height: 1.7; }

/* ---------- كروت الأرقام ---------- */
.rpt-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.rpt-kpi { border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px 11px; background: #f8fafc; }
.rpt-kpi-label { font-size: 10px; font-weight: 800; color: #64748b; line-height: 1.6; }
.rpt-kpi-value { margin-top: 1px; font-size: 19px; font-weight: 900; line-height: 1.35; color: #0f172a; font-variant-numeric: tabular-nums; }
.rpt-kpi-sub { font-size: 9.5px; font-weight: 700; color: #64748b; line-height: 1.6; margin-top: 1px; }
.rpt-kpi.is-indigo .rpt-kpi-value { color: #4338ca; }
.rpt-kpi.is-green .rpt-kpi-value { color: #047857; }
.rpt-kpi.is-amber .rpt-kpi-value { color: #b45309; }
.rpt-kpi.is-rose .rpt-kpi-value { color: #be123c; }
.rpt-kpi.is-slate .rpt-kpi-value { color: #334155; }

/* ---------- التوزيع ---------- */
.rpt-card { border: 1px solid #e2e8f0; border-radius: 14px; padding: 11px 14px; background: #ffffff; }
.rpt-dist-row { display: grid; grid-template-columns: 84px 1fr 96px; align-items: center; gap: 10px; padding: 2.5px 0; }
.rpt-dist-label { font-size: 11px; font-weight: 800; color: #334155; white-space: nowrap; }
.rpt-dist-track { height: 13px; border-radius: 999px; background: #f1f5f9; border: 1px solid #e2e8f0; overflow: hidden; }
.rpt-dist-fill { height: 100%; border-radius: 999px; background: #4f46e5; }
.rpt-dist-fill.c0 { background: #e11d48; }
.rpt-dist-fill.c1 { background: #d97706; }
.rpt-dist-fill.c2 { background: #6366f1; }
.rpt-dist-fill.c3 { background: #0d9488; }
.rpt-dist-fill.c4 { background: #059669; }
.rpt-dist-count { font-size: 11px; font-weight: 800; color: #334155; white-space: nowrap; font-variant-numeric: tabular-nums; }
.rpt-dist-count span { color: #64748b; font-weight: 700; font-size: 10px; }

/* ---------- مفتاح الألوان (Legend) ---------- */
.rpt-legend { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; }

/* ---------- الجداول ---------- */
.rpt-table { width: 100%; border-collapse: collapse; font-size: 11px; line-height: 1.6; }
.rpt-table th, .rpt-table td { border: 1px solid #e2e8f0; padding: 5px 7px; text-align: right; vertical-align: middle; }
.rpt-table thead th { background: #eef2ff; color: #1e1b4b; font-weight: 900; font-size: 10.5px; white-space: nowrap; }
.rpt-table tbody tr:nth-child(even) td { background: #f8fafc; }
.rpt-table tbody tr.rpt-row-amber td { background: #fffbeb; }
.rpt-table tbody tr.rpt-row-rose td { background: #fff5f5; }
.rpt-table tbody tr.rpt-row-muted td { color: #64748b; }
.rpt-table tfoot td { background: #f1f5f9; font-weight: 800; color: #334155; }
.rpt-center { text-align: center; }
.rpt-nowrap { white-space: nowrap; }
.rpt-name { font-weight: 800; color: #0f172a; line-height: 1.55; }
.rpt-subline { display: block; font-size: 9.5px; font-weight: 600; color: #64748b; line-height: 1.55; }
.rpt-num { font-weight: 800; white-space: nowrap; font-variant-numeric: tabular-nums; }
.rpt-muted { color: #64748b; font-weight: 600; }
.rpt-badge { display: inline-block; border-radius: 7px; padding: 1px 8px; font-size: 10px; font-weight: 900; white-space: nowrap; line-height: 1.75; }
.rpt-badge-green { background: #ecfdf5; color: #047857; }
.rpt-badge-amber { background: #fffbeb; color: #b45309; }
.rpt-badge-rose { background: #fff1f2; color: #be123c; }
.rpt-badge-slate { background: #f1f5f9; color: #475569; }
.rpt-badge-indigo { background: #eef2ff; color: #3730a3; }
.rpt-badge-violet { background: #f5f3ff; color: #6d28d9; }
.rpt-pct { font-weight: 900; font-size: 12px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.rpt-pct-green { color: #047857; }
.rpt-pct-amber { color: #b45309; }
.rpt-pct-rose { color: #be123c; }
.rpt-pct-slate { color: #64748b; }
.rpt-note-inline { font-size: 9px; font-weight: 800; color: #b45309; white-space: nowrap; }
.rpt-reasons { font-size: 10.5px; font-weight: 700; color: #7c2d12; line-height: 1.8; }
.rpt-reason-sep { color: #cbd5e1; margin: 0 4px; }

/* ---------- تحليل الأسئلة ---------- */
.rpt-q { font-weight: 800; color: #0f172a; line-height: 1.7; }
.rpt-q-opts { margin-top: 3px; font-size: 9.5px; font-weight: 600; color: #64748b; line-height: 1.9; }
.rpt-q-opts b { color: #334155; font-weight: 800; }
.rpt-q-opts .is-correct { color: #047857; font-weight: 800; }
.rpt-mini { display: flex; align-items: center; gap: 6px; }
.rpt-mini-track { flex: 1; min-width: 38px; height: 7px; border-radius: 999px; background: #f1f5f9; border: 1px solid #e2e8f0; overflow: hidden; }
.rpt-mini-fill { height: 100%; border-radius: 999px; background: #059669; }
.rpt-mini-fill.is-low { background: #e11d48; }
.rpt-mini-fill.is-mid { background: #d97706; }
.rpt-table tbody tr.rpt-attn td { background: #fff7ed; }
.rpt-q-flag { display: inline-block; margin-right: 4px; border-radius: 6px; padding: 0 6px; font-size: 9.5px; font-weight: 900; background: #fff1f2; color: #be123c; white-space: nowrap; }

/* ---------- مصفوفة الكورس ---------- */
.rpt-table.rpt-matrix { font-size: 9.5px; line-height: 1.5; }
.rpt-table.rpt-matrix th, .rpt-table.rpt-matrix td { padding: 3px 4px; }
.rpt-table.rpt-matrix thead th { white-space: normal; vertical-align: bottom; line-height: 1.4; font-size: 9.5px; }
.rpt-col-quiz { background: #e0e7ff; color: #312e81; }
.rpt-col-asg { background: #ccfbf1; color: #115e59; }
.rpt-col-info { background: #f1f5f9; color: #334155; }
.rpt-code { display: inline-block; border-radius: 6px; padding: 0 6px; font-size: 9.5px; font-weight: 900; white-space: nowrap; line-height: 1.7; }
.rpt-code.is-quiz { background: #e0e7ff; color: #312e81; }
.rpt-code.is-asg { background: #ccfbf1; color: #115e59; }
.rpt-cell { text-align: center; white-space: nowrap; font-weight: 800; font-variant-numeric: tabular-nums; }
.rpt-cell-pass { background: #ecfdf5; color: #047857; }
.rpt-cell-fail { background: #fff1f2; color: #be123c; }
.rpt-cell-pending { background: #fffbeb; color: #b45309; font-size: 8.5px; white-space: normal; line-height: 1.4; }
.rpt-cell-missing { background: #f8fafc; color: #64748b; font-weight: 700; white-space: normal; font-size: 8.5px; }
.rpt-table.rpt-matrix tbody tr:nth-child(even) td.rpt-cell-pass { background: #ecfdf5; }
.rpt-table.rpt-matrix tbody tr:nth-child(even) td.rpt-cell-fail { background: #fff1f2; }
.rpt-table.rpt-matrix tbody tr:nth-child(even) td.rpt-cell-pending { background: #fffbeb; }
.rpt-table.rpt-matrix tbody tr:nth-child(even) td.rpt-cell-missing { background: #f8fafc; }
.rpt-table.rpt-matrix tbody tr.rpt-row-muted td { color: #64748b; }

/* ---------- حالات فارغة + الفوتر ---------- */
.rpt-empty { border: 1px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; padding: 13px; text-align: center; font-size: 12px; font-weight: 700; color: #64748b; }
.rpt-footer { margin-top: 22px; border-top: 1px solid #e2e8f0; padding-top: 10px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; font-size: 10px; font-weight: 700; color: #64748b; line-height: 1.8; }
`;

const PRINT_CSS = (orientation: "portrait" | "landscape") => `
@page { size: A4 ${orientation}; margin: 10mm 9mm; }
@media print {
  html, body { background: #ffffff !important; }
  header, footer, aside, nav, .no-print, .rpt-toolbar, .rpt-hint, .rpt-demo { display: none !important; }
  body > main { padding: 0 !important; margin: 0 !important; }
  body > main > div { max-width: none !important; margin: 0 !important; padding: 0 !important; }
  body > main > div > div.mb-6 { display: none !important; }
  body > main > div > div[class*="grid"] { display: block !important; }
  body > main > div > div[class*="grid"] > div { min-width: 0 !important; }
  .rpt-page { max-width: none !important; margin: 0 !important; padding: 0 !important; }
  .rpt-doc {
    border: 0 !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    padding: 0 !important;
    margin: 0 !important;
    font-size: 11.5px !important;
    -webkit-text-size-adjust: 100%;
  }
  .rpt-doc *, .rpt-doc *::before, .rpt-doc *::after {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .rpt-head { break-inside: avoid; break-after: avoid; page-break-after: avoid; }
  .rpt-banner { break-inside: avoid; }
  .rpt-section-title { break-after: avoid; }
  .rpt-kpis, .rpt-card, .rpt-empty { break-inside: avoid; }
  .rpt-section { margin-top: 14px; }
  .rpt-table { font-size: 9.8px; }
  .rpt-table thead { display: table-header-group; }
  .rpt-table tr { break-inside: avoid; page-break-inside: avoid; }
  .rpt-table th, .rpt-table td { padding: 3.5px 5px; }
  .rpt-table.rpt-matrix { font-size: 8.4px; }
  .rpt-table.rpt-matrix th, .rpt-table.rpt-matrix td { padding: 2.5px 3px; }
  .rpt-table.rpt-matrix thead th { font-size: 8.4px; }
  .rpt-footer { break-inside: avoid; }
  .rpt-title { font-size: 20px; }
}
`;

export function buildReportCss(orientation: "portrait" | "landscape" = "portrait"): string {
  return `${BASE_CSS}\n${PRINT_CSS(orientation)}`;
}
