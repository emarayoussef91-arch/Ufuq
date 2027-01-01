// Pure, zero-I/O helpers for Smart Notes, Learning Goals, and Lesson Discussions.

export function formatVideoTimestamp(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "";
  }
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Parses "mm:ss", "h:mm:ss", or raw seconds string into a non-negative integer.
 * Returns null for empty input, or undefined if invalid.
 */
export function parseVideoTimestamp(raw: string | null | undefined): number | null | undefined {
  const clean = (raw ?? "").trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    const n = Number(clean);
    return Number.isSafeInteger(n) && n >= 0 && n <= 86400 ? n : undefined;
  }
  const parts = clean.split(":");
  if (parts.length !== 2 && parts.length !== 3) return undefined;
  if (!parts.every((p) => /^\d{1,2}$/.test(p))) return undefined;
  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return undefined;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60 || h > 24) return undefined;
  return h * 3600 + m * 60 + s;
}

export function validateNoteInput(input: {
  content: string;
  tag?: string | null;
  timestampRaw?: string | null;
}):
  | { ok: true; content: string; tag: string | null; videoTimestampSeconds: number | null }
  | { ok: false; error: string } {
  const content = (input.content ?? "").trim();
  if (!content) return { ok: false, error: "اكتب نص الملاحظة الأول" };
  if (content.length > 4000)
    return { ok: false, error: "الملاحظة طويلة جدًا (الحد الأقصى 4000 حرف)" };

  const rawTag = (input.tag ?? "").trim();
  if (rawTag.length > 40) return { ok: false, error: "الوسم يجب ألا يزيد عن 40 حرفًا" };
  const tag = rawTag || null;

  const ts = parseVideoTimestamp(input.timestampRaw);
  if (ts === undefined) {
    return { ok: false, error: "صيغة الوقت غير صحيحة — استخدم مثلاً 02:30 أو 1:05:10" };
  }
  return { ok: true, content, tag, videoTimestampSeconds: ts };
}

export function filterNotes<T extends { content: string; tag: string | null }>(
  notes: T[],
  query: string,
  selectedTag = "",
): T[] {
  const q = query.trim().toLowerCase();
  const tag = selectedTag.trim().toLowerCase();
  return notes.filter((n) => {
    if (tag && (n.tag ?? "").toLowerCase() !== tag) return false;
    if (!q) return true;
    return n.content.toLowerCase().includes(q) || (n.tag ?? "").toLowerCase().includes(q);
  });
}

export function validateGoalInput(input: {
  title: string;
  weeklyLessonsTarget?: number | string;
  targetDate?: string | null;
}):
  | { ok: true; title: string; weeklyLessonsTarget: number; targetDate: string | null }
  | { ok: false; error: string } {
  const title = (input.title ?? "").trim();
  if (title.length < 2) return { ok: false, error: "اكتب عنوان هدف واضح (حرفين على الأقل)" };
  if (title.length > 160)
    return { ok: false, error: "عنوان الهدف طويل جدًا (الحد الأقصى 160 حرفًا)" };

  const targetNum = Number(input.weeklyLessonsTarget ?? 3);
  if (!Number.isInteger(targetNum) || targetNum < 1 || targetNum > 50) {
    return { ok: false, error: "عدد الدروس الأسبوعي يجب أن يكون بين 1 و 50" };
  }

  const rawDate = (input.targetDate ?? "").trim();
  if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { ok: false, error: "تاريخ الهدف غير صحيح" };
  }
  return { ok: true, title, weeklyLessonsTarget: targetNum, targetDate: rawDate || null };
}

export function validateDiscussionBody(
  raw: string,
): { ok: true; body: string } | { ok: false; error: string } {
  const body = (raw ?? "").trim();
  if (body.length < 2) return { ok: false, error: "اكتب سؤالك أو ردّك الأول" };
  if (body.length > 2500) return { ok: false, error: "النص طويل جدًا (الحد الأقصى 2500 حرف)" };
  return { ok: true, body };
}

export type DiscussionRow = {
  id: string;
  parent_id: string | null;
  author_id: string;
  author_name: string;
  author_role: string;
  body: string;
  is_pinned: boolean;
  is_resolved: boolean;
  is_hidden: boolean;
  created_at: string;
};

export type DiscussionThread = DiscussionRow & { replies: DiscussionRow[] };

export function groupDiscussionThreads(
  rows: DiscussionRow[],
  options: { includeHidden: boolean; viewerId: string },
): DiscussionThread[] {
  const visible = rows.filter(
    (r) => options.includeHidden || !r.is_hidden || r.author_id === options.viewerId,
  );
  const replyMap = new Map<string, DiscussionRow[]>();
  const roots: DiscussionRow[] = [];

  for (const r of visible) {
    if (r.parent_id) {
      const list = replyMap.get(r.parent_id) ?? [];
      list.push(r);
      replyMap.set(r.parent_id, list);
    } else {
      roots.push(r);
    }
  }

  roots.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return roots.map((root) => ({
    ...root,
    replies: (replyMap.get(root.id) ?? []).sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    ),
  }));
}
