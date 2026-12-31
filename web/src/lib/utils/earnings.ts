import type {
  Payout,
  TeacherCourseEarnings,
  TeacherEarningsSummary,
  TeacherMonthlyEarnings,
  TeacherSaleRow,
} from "../types/index.ts";

export const CAIRO_TZ = "Africa/Cairo";

export type RawPaidOrder = {
  id: string;
  course_id: string;
  amount: number | string;
  platform_fee: number | string;
  teacher_share: number | string;
  payment_method: string | null;
  created_at: string;
};

export type EarningsFilters = {
  from: string;
  to: string;
  course: string;
  fromIso: string | null;
  toIso: string | null;
  error: string | null;
};

function cairoWallParts(instantMs: number): Record<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TZ,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return map;
}

function cairoOffsetMs(instantMs: number): number {
  const p = cairoWallParts(instantMs);
  const hour = Number(p.hour) === 24 ? 0 : Number(p.hour);
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    hour,
    Number(p.minute),
    Number(p.second),
  );
  return asUtc - instantMs;
}

function parseDateParts(dateStr: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr ?? "").trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d)
    return null;
  return { y, m: mo, d };
}

/** بداية اليوم (00:00) بتوقيت القاهرة كـ UTC Date */
export function cairoDayStartUtc(dateStr: string): Date | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const wall = Date.UTC(parts.y, parts.m - 1, parts.d, 0, 0, 0);
  let guess = wall - cairoOffsetMs(wall);
  guess = wall - cairoOffsetMs(guess);
  const date = new Date(guess);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** بداية اليوم التالي بتوقيت القاهرة (حد أعلى غير شامل) */
export function cairoNextDayStartUtc(dateStr: string): Date | null {
  const parts = parseDateParts(dateStr);
  if (!parts) return null;
  const next = new Date(Date.UTC(parts.y, parts.m - 1, parts.d + 1));
  const nextStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
  return cairoDayStartUtc(nextStr);
}

/** تاريخ اليوم بتوقيت القاهرة بصيغة YYYY-MM-DD */
export function cairoDateKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const p = cairoWallParts(d.getTime());
  return `${p.year}-${p.month}-${p.day}`;
}

/** مفتاح الشهر بتوقيت القاهرة بصيغة YYYY-MM */
export function cairoMonthKey(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const p = cairoWallParts(d.getTime());
  return `${p.year}-${p.month}`;
}

export function cairoMonthLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  try {
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15)).toLocaleDateString("ar-EG", {
      timeZone: "UTC",
      month: "short",
      year: "numeric",
    });
  } catch {
    return monthKey;
  }
}

function shiftMonthKey(monthKey: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** آخر n شهور (شامل الشهر الحالي) بتوقيت القاهرة */
export function lastNMonthsCairo(n: number, now: Date = new Date()): string[] {
  const count = Math.max(1, Math.floor(n));
  const current = cairoMonthKey(now);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) out.push(shiftMonthKey(current, -i));
  return out;
}

/** يحوّل فلاتر التاريخ (YYYY-MM-DD بتوقيت القاهرة) إلى حدود UTC */
export function parseEarningsFilters(
  raw: { from?: string | null; to?: string | null; course?: string | null },
  now: Date = new Date(),
): EarningsFilters {
  const from = (raw.from ?? "").trim();
  const to = (raw.to ?? "").trim();
  const course = (raw.course ?? "").trim();
  let fromIso: string | null = null;
  let toIso: string | null = null;
  let error: string | null = null;

  if (from) {
    const start = cairoDayStartUtc(from);
    if (!start) error = "تاريخ البداية غير صحيح";
    else fromIso = start.toISOString();
  }
  if (to) {
    const end = cairoNextDayStartUtc(to);
    if (!end) error = "تاريخ النهاية غير صحيح";
    else toIso = end.toISOString();
  }
  if (!error && fromIso && toIso && new Date(fromIso).getTime() >= new Date(toIso).getTime()) {
    error = "تاريخ البداية لازم يكون قبل تاريخ النهاية";
  }
  if (!error && toIso && new Date(toIso).getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
    // تواريخ مستقبلية مسموحة كحد أعلى لكن مش هنعتبرها خطأ
  }

  return { from, to, course, fromIso, toIso, error };
}

export function inDateRange(iso: string, fromIso: string | null, toIso: string | null): boolean {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  if (fromIso && t < new Date(fromIso).getTime()) return false;
  if (toIso && t >= new Date(toIso).getTime()) return false;
  return true;
}

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export type EarningsAggregate = {
  summary: TeacherEarningsSummary;
  sales: TeacherSaleRow[];
  by_course: TeacherCourseEarnings[];
  monthly: TeacherMonthlyEarnings[];
};

/**
 * تجميع أرباح المدرس من الطلبات المدفوعة فقط:
 * - الملخص (الإجمالي/العمولة/الصافي/المتاح) دايمًا كل الفترات.
 * - سجل المبيعات + الأرباح لكل كورس + الرسم الشهري بيتأثروا بفلتر التاريخ والكورس.
 */
export function aggregateTeacherEarnings(input: {
  orders: RawPaidOrder[];
  courses: Array<{ id: string; title: string }>;
  payouts: Array<Pick<Payout, "amount" | "status">>;
  filters: { fromIso: string | null; toIso: string | null; course: string };
  now?: Date;
}): EarningsAggregate {
  const now = input.now ?? new Date();
  const courseTitle = new Map(input.courses.map((c) => [c.id, c.title]));
  const orders = input.orders.map((o) => ({
    id: o.id,
    course_id: o.course_id,
    course_title: courseTitle.get(o.course_id) ?? "كورس",
    amount: round2(Number(o.amount) || 0),
    platform_fee: round2(Number(o.platform_fee) || 0),
    teacher_share: round2(Number(o.teacher_share) || 0),
    payment_method: o.payment_method ?? "manual",
    created_at: o.created_at,
  }));

  let totalSales = 0;
  let totalCommission = 0;
  let netEarnings = 0;
  for (const o of orders) {
    totalSales += o.amount;
    totalCommission += o.platform_fee;
    netEarnings += o.teacher_share;
  }
  let paidPayouts = 0;
  let pendingPayouts = 0;
  for (const p of input.payouts) {
    const amt = Number(p.amount) || 0;
    if (p.status === "paid") paidPayouts += amt;
    else if (p.status === "pending") pendingPayouts += amt;
  }
  const summary: TeacherEarningsSummary = {
    total_sales: round2(totalSales),
    total_commission: round2(totalCommission),
    net_earnings: round2(netEarnings),
    paid_payouts: round2(paidPayouts),
    pending_payouts: round2(pendingPayouts),
    available_balance: round2(netEarnings - paidPayouts - pendingPayouts),
    paid_orders_count: orders.length,
  };

  const { fromIso, toIso, course } = input.filters;
  const filtered = orders.filter(
    (o) => inDateRange(o.created_at, fromIso, toIso) && (!course || o.course_id === course),
  );

  const sales: TeacherSaleRow[] = [...filtered]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 200);

  const byCourseMap = new Map<string, TeacherCourseEarnings>();
  for (const o of filtered) {
    const cur =
      byCourseMap.get(o.course_id) ??
      ({
        course_id: o.course_id,
        title: o.course_title,
        sales_count: 0,
        total_sales: 0,
        commission: 0,
        net: 0,
      } satisfies TeacherCourseEarnings);
    cur.sales_count += 1;
    cur.total_sales = round2(cur.total_sales + o.amount);
    cur.commission = round2(cur.commission + o.platform_fee);
    cur.net = round2(cur.net + o.teacher_share);
    byCourseMap.set(o.course_id, cur);
  }
  const by_course = Array.from(byCourseMap.values()).sort((a, b) => b.net - a.net);

  // الرسم الشهري: آخر 12 شهر (أو من بداية الفلتر لو أحدث) لحد الشهر الحالي/نهاية الفلتر
  const currentMonth = cairoMonthKey(now);
  let months = lastNMonthsCairo(12, now);
  if (fromIso) {
    const fromMonth = cairoMonthKey(fromIso);
    months = months.filter((m) => m >= fromMonth);
    if (months.length === 0) months = [fromMonth];
  }
  if (toIso) {
    // toIso هو بداية اليوم التالي لآخر يوم في الفلتر
    const endInstant = new Date(new Date(toIso).getTime() - 1);
    const toMonth = cairoMonthKey(endInstant);
    months = months.filter((m) => m <= toMonth);
    if (months.length === 0) months = [toMonth];
  }
  const monthSet = new Set(months);
  const monthMap = new Map<string, TeacherMonthlyEarnings>();
  for (const m of months) {
    monthMap.set(m, {
      month: m,
      label: cairoMonthLabel(m),
      sales: 0,
      commission: 0,
      net: 0,
      orders: 0,
    });
  }
  for (const o of filtered) {
    const key = cairoMonthKey(o.created_at);
    if (!monthSet.has(key)) continue;
    const cur = monthMap.get(key);
    if (!cur) continue;
    cur.orders += 1;
    cur.sales = round2(cur.sales + o.amount);
    cur.commission = round2(cur.commission + o.platform_fee);
    cur.net = round2(cur.net + o.teacher_share);
  }
  const monthly = months.map((m) => monthMap.get(m) as TeacherMonthlyEarnings);

  // نضمن إن الشهر الحالي موجود دايمًا في الرسم حتى لو الفلتر قديم
  if (!monthly.some((m) => m.month === currentMonth) && !toIso) {
    monthly.push({
      month: currentMonth,
      label: cairoMonthLabel(currentMonth),
      sales: 0,
      commission: 0,
      net: 0,
      orders: 0,
    });
  }

  return { summary, sales, by_course, monthly };
}
