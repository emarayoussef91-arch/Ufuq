import { formatCairoDateTime, formatNumber } from "@/lib/utils/format";
import { roundTo } from "@/lib/utils/report-utils";
import type { AssignmentStudentReportRow, QuizStudentReportRow } from "@/lib/utils/report-utils";

// دوال تنسيق مشتركة بين مكوّنات التقارير (أرقام/نسب/تواريخ عربية + ألوان الحالات)

export function fmtNum(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return formatNumber(roundTo(value, digits));
}

export function fmtPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(roundTo(value, digits))}%`;
}

export function fmtScore(score: number | null | undefined, max: number | null | undefined): string {
  if (score === null || score === undefined) return "—";
  return `${fmtNum(score, 2)} / ${fmtNum(max ?? 0, 2)}`;
}

export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return formatCairoDateTime(value);
}

export function studentContactLine(student: {
  email: string | null;
  phone: string | null;
  guardian_phone: string | null;
}): string {
  const parts: string[] = [];
  if (student.phone) parts.push(student.phone);
  if (student.guardian_phone) parts.push(`ولي الأمر: ${student.guardian_phone}`);
  if (parts.length === 0 && student.email) parts.push(student.email);
  return parts.join(" • ");
}

export type Tone = "green" | "amber" | "rose" | "slate" | "indigo";

/** لون النسبة حسب النجاح (ناجح = أخضر، راسب = وردي/أحمر) */
export function resultTone(passed: boolean | null | undefined): Tone {
  if (passed === true) return "green";
  if (passed === false) return "rose";
  return "slate";
}

/** لون النسبة المعتمدة حسب 50% (حد المتابعة) */
export function percentToneOf(percent: number | null | undefined): Tone {
  if (percent === null || percent === undefined) return "slate";
  if (percent < 50) return "rose";
  if (percent < 65) return "amber";
  if (percent < 80) return "indigo";
  return "green";
}

export function pctClass(tone: Tone): string {
  return `rpt-pct rpt-pct-${tone}`;
}

export type StatusBadge = { label: string; cls: string };

export function quizRowBadge(row: QuizStudentReportRow): StatusBadge {
  if (row.status === "released") {
    return row.passed
      ? { label: "معتمد — ناجح", cls: "rpt-badge rpt-badge-green" }
      : { label: "معتمد — راسب", cls: "rpt-badge rpt-badge-rose" };
  }
  if (row.status === "pending_approval")
    return { label: "بانتظار الاعتماد", cls: "rpt-badge rpt-badge-amber" };
  if (row.status === "in_progress")
    return { label: "بدأ ولم يسلّم", cls: "rpt-badge rpt-badge-slate" };
  return { label: "لم يبدأ", cls: "rpt-badge rpt-badge-slate" };
}

export function assignmentRowBadge(row: AssignmentStudentReportRow): StatusBadge {
  if (row.status === "graded") return { label: "معتمد", cls: "rpt-badge rpt-badge-green" };
  if (row.status === "pending_grading")
    return { label: "قيد التصحيح", cls: "rpt-badge rpt-badge-amber" };
  return { label: "لم يسلّم", cls: "rpt-badge rpt-badge-slate" };
}

export const OPTION_LETTERS = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي"];
