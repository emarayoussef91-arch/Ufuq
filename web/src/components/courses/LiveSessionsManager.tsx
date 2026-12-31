"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LiveSession } from "@/lib/types";
import {
  cairoLocalInputToIso,
  formatCairoDateTime,
  formatCairoTime,
  toCairoLocalInput,
} from "@/lib/utils/format";
import {
  createLiveSessionAction,
  deleteLiveSessionAction,
  updateLiveSessionAction,
} from "@/app/teacher/actions";

type Props = {
  courseId: string;
  sessions: LiveSession[];
  serverNow: string;
};

type FormPayload = {
  title: string;
  zoomLink: string;
  passcode: string;
  startAt: string;
  endAt: string;
};

type FormResult = { ok: boolean; error?: string };

type FormInitial = {
  title?: string;
  zoomLink?: string | null;
  passcode?: string | null;
  startAt?: string | null;
  endAt?: string | null;
};

const inputCls =
  "w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-sm outline-none focus:border-uf-brand";

function SessionForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: FormInitial;
  submitLabel: string;
  onSubmit: (payload: FormPayload) => Promise<FormResult>;
  onCancel?: () => void;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [zoomLink, setZoomLink] = useState(initial?.zoomLink ?? "");
  const [passcode, setPasscode] = useState(initial?.passcode ?? "");
  const [startAt, setStartAt] = useState(toCairoLocalInput(initial?.startAt));
  const [endAt, setEndAt] = useState(toCairoLocalInput(initial?.endAt));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const isoStart = cairoLocalInputToIso(startAt);
    const isoEnd = cairoLocalInputToIso(endAt);
    if (!isoStart || !isoEnd) {
      setError("حدد وقت البداية ووقت النهاية");
      return;
    }
    if (new Date(isoEnd).getTime() <= new Date(isoStart).getTime()) {
      setError("وقت النهاية لازم يكون بعد وقت البداية");
      return;
    }
    startTransition(async () => {
      const res = await onSubmit({ title, zoomLink, passcode, startAt: isoStart, endAt: isoEnd });
      if (!res.ok) {
        setError(res.error ?? "حصل خطأ، حاول تاني");
        return;
      }
      if (!initial) {
        setTitle("");
        setZoomLink("");
        setPasscode("");
        setStartAt("");
        setEndAt("");
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">عنوان الجلسة *</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
          placeholder="مثال: مراجعة الوحدة الأولى — أسئلة الطلبة"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">رابط الزوم *</label>
        <input
          value={zoomLink}
          onChange={(e) => setZoomLink(e.target.value)}
          required
          type="url"
          dir="ltr"
          placeholder="https://zoom.us/j/..."
          className={inputCls}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">
          وقت البداية — بتوقيت القاهرة *
        </label>
        <input
          value={startAt}
          onChange={(e) => setStartAt(e.target.value)}
          required
          type="datetime-local"
          dir="ltr"
          className={inputCls}
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">
          وقت النهاية — بتوقيت القاهرة *
        </label>
        <input
          value={endAt}
          onChange={(e) => setEndAt(e.target.value)}
          required
          type="datetime-local"
          dir="ltr"
          className={inputCls}
        />
      </div>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-uf-ink-2">
          كلمة سر الزوم (اختياري)
        </label>
        <input
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          maxLength={100}
          dir="ltr"
          placeholder="لو الجلسة عليها Passcode"
          className={inputCls}
        />
      </div>
      {error && (
        <p className="rounded-xl bg-uf-danger-soft px-3 py-2 text-xs font-semibold text-uf-danger sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-uf-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-uf-brand-hover disabled:opacity-60"
        >
          {pending ? "جاري الحفظ..." : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-xl border border-uf-border px-4 py-2.5 text-xs font-bold text-uf-ink-2 hover:bg-uf-surface-muted"
          >
            إلغاء
          </button>
        )}
      </div>
    </form>
  );
}

export default function LiveSessionsManager({ courseId, sessions, serverNow }: Props) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState(() => {
    const t = new Date(serverNow).getTime();
    return Number.isFinite(t) ? t : 0;
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const sorted = useMemo(() => {
    const rank = (s: LiveSession) => {
      const start = new Date(s.start_at).getTime();
      const end = new Date(s.end_at).getTime();
      if (nowMs >= start && nowMs < end) return 0;
      if (nowMs < start) return 1;
      return 2;
    };
    return [...sessions].sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      const diff = new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
      return ra === 2 ? -diff : diff;
    });
  }, [sessions, nowMs]);

  async function remove(sessionId: string) {
    if (!window.confirm("متأكد إنك عايز تحذف جلسة البث دي؟")) return;
    setDeleteError("");
    setDeletingId(sessionId);
    const res = await deleteLiveSessionAction(sessionId);
    setDeletingId(null);
    if (!res.ok) {
      setDeleteError(res.error ?? "تعذر حذف الجلسة");
      return;
    }
    if (editingId === sessionId) setEditingId(null);
    router.refresh();
  }

  function statusOf(s: LiveSession): "live" | "upcoming" | "ended" {
    const start = new Date(s.start_at).getTime();
    const end = new Date(s.end_at).getTime();
    if (nowMs >= start && nowMs < end) return "live";
    if (nowMs < start) return "upcoming";
    return "ended";
  }

  return (
    <div className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
      <div>
        <h2 className="text-lg font-black text-uf-ink">🔴 البث المباشر (Zoom)</h2>
        <p className="mt-1 text-xs font-semibold leading-6 text-uf-ink-3">
          ضيف جلسة بموعدها ورابط الزوم. الطلبة المشتركين هيشوفوا الموعد، ورابط الزوم هيظهر لهم
          تلقائيًا وقت البث بس — ومش متاح قبل الميعاد ولا بعد ما يخلص.
        </p>
      </div>

      {sorted.length === 0 ? (
        <p className="mt-4 rounded-xl bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink-3">
          لسه مفيش جلسات بث مباشر — ضيف أول جلسة من تحت.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {sorted.map((s) => {
            const status = statusOf(s);
            const badge =
              status === "live"
                ? { label: "🔴 مباشر الآن", cls: "bg-uf-danger-soft text-uf-danger" }
                : status === "upcoming"
                  ? { label: "قادم", cls: "bg-uf-brand-soft text-uf-brand-ink" }
                  : { label: "انتهى", cls: "bg-uf-surface-muted text-uf-ink-3" };
            const editing = editingId === s.id;
            return (
              <li key={s.id} className="rounded-uf-xl border border-uf-border p-4">
                {editing ? (
                  <div>
                    <h3 className="mb-3 text-sm font-extrabold text-uf-ink">تعديل الجلسة</h3>
                    <SessionForm
                      initial={{
                        title: s.title,
                        zoomLink: s.zoom_link ?? "",
                        passcode: s.passcode ?? "",
                        startAt: s.start_at,
                        endAt: s.end_at,
                      }}
                      submitLabel="حفظ التعديلات"
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (payload) => {
                        const res = await updateLiveSessionAction({ sessionId: s.id, ...payload });
                        if (res.ok) {
                          setEditingId(null);
                          router.refresh();
                        }
                        return res;
                      }}
                    />
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-uf-ink">{s.title}</span>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-uf-ink-3">
                        {formatCairoDateTime(s.start_at)} — {formatCairoTime(s.end_at)}{" "}
                        <span className="text-uf-ink-3">(بتوقيت القاهرة)</span>
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-uf-ink-3">
                        <span className="max-w-full truncate" dir="ltr">
                          🔗 {s.zoom_link || "مفيش رابط"}
                        </span>
                        {s.passcode && (
                          <span>
                            Passcode:{" "}
                            <span dir="ltr" className="font-mono text-uf-ink-2">
                              {s.passcode}
                            </span>
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(s.id);
                          setDeleteError("");
                        }}
                        className="rounded-xl border border-uf-border px-3.5 py-2 text-xs font-bold text-uf-ink-2 hover:border-uf-brand hover:text-uf-brand-ink"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(s.id)}
                        disabled={deletingId === s.id}
                        className="rounded-xl border border-uf-danger/25 px-3.5 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft disabled:opacity-60"
                      >
                        {deletingId === s.id ? "جاري الحذف..." : "حذف"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deleteError && (
        <p className="mt-3 rounded-xl bg-uf-danger-soft px-3 py-2 text-xs font-semibold text-uf-danger">
          {deleteError}
        </p>
      )}

      <details className="mt-5 border-t border-uf-border pt-4" open={sorted.length === 0}>
        <summary className="cursor-pointer select-none text-xs font-extrabold text-uf-brand-ink hover:underline">
          + إضافة جلسة بث مباشر جديدة
        </summary>
        <div className="mt-4 rounded-uf-xl border border-uf-border bg-uf-surface-muted p-4">
          <SessionForm
            submitLabel="إضافة الجلسة"
            onSubmit={async (payload) => {
              const res = await createLiveSessionAction({ courseId, ...payload });
              if (res.ok) router.refresh();
              return res;
            }}
          />
        </div>
      </details>
    </div>
  );
}
