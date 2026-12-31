"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveSessionPublic } from "@/lib/types";
import { formatCairoDateTime, formatCountdown } from "@/lib/utils/format";
import { getLiveJoinLinkAction } from "@/app/actions/live";

type Props = {
  sessions: LiveSessionPublic[];
  /** وقت السيرفر وقت الرندر (ISO) — لتفادي اختلاف التوقيت مع جهاز الطالب */
  serverNow: string;
  /** صاحب الكورس/الإدارة: يقدر يشوف الرابط قبل الميعاد (معاينة) */
  canJoinAnytime?: boolean;
};

type LinkInfo = { zoomLink: string; passcode: string | null };

/**
 * بانر البث المباشر داخل مشغل الكورس:
 *  - الجلسة الجارية: زر «انضم للبث» — الرابط بييجي من السيرفر وقت البث بس.
 *  - الجلسات القادمة: Title + الميعاد + عدّاد تنازلي (من غير أي رابط).
 *  - قبل البداية أو بعد النهاية: مفيش رابط بيوصل للمتصفح خالص.
 */
export default function LiveSessionsBanner({ sessions, serverNow, canJoinAnytime = false }: Props) {
  const [nowMs, setNowMs] = useState<number>(() => {
    const t = new Date(serverNow).getTime();
    return Number.isFinite(t) ? t : 0;
  });
  const [links, setLinks] = useState<Record<string, LinkInfo>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const requestedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const fetchLink = useCallback(async (sessionId: string, force = false) => {
    if (requestedRef.current.has(sessionId) && !force) return;
    requestedRef.current.add(sessionId);
    setLoadingId(sessionId);
    setErrors((prev) => {
      if (!(sessionId in prev)) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
    const res = await getLiveJoinLinkAction(sessionId);
    setLoadingId((cur) => (cur === sessionId ? null : cur));
    if (res.ok) {
      setLinks((prev) => ({
        ...prev,
        [sessionId]: { zoomLink: res.zoomLink, passcode: res.passcode },
      }));
    } else {
      setErrors((prev) => ({ ...prev, [sessionId]: res.error }));
    }
  }, []);

  const active = sessions.filter((s) => {
    const start = new Date(s.start_at).getTime();
    const end = new Date(s.end_at).getTime();
    return nowMs >= start && nowMs < end;
  });
  const upcoming = sessions
    .filter((s) => new Date(s.start_at).getTime() > nowMs)
    .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime());

  // أول ما البث يبدأ: نجيب الرابط تلقائيًا (السيرفر هو اللي بيحدد مسموح ولا لأ)
  useEffect(() => {
    for (const s of active) {
      if (!links[s.id] && !requestedRef.current.has(s.id)) {
        void fetchLink(s.id);
      }
    }
  }, [active, links, fetchLink]);

  if (active.length === 0 && upcoming.length === 0) return null;

  return (
    <div className="space-y-3">
      {active.map((s) => {
        const endMs = new Date(s.end_at).getTime();
        const link = links[s.id];
        const loading = loadingId === s.id;
        const error = errors[s.id];
        return (
          <div
            key={s.id}
            className="rounded-uf-xl border border-uf-danger/25 bg-gradient-to-l from-uf-danger-soft via-uf-surface to-uf-surface p-4 shadow-uf-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="relative flex h-3 w-3 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-uf-danger opacity-75" />
                  <span className="relative inline-flex h-3 w-3 rounded-full bg-uf-danger-solid" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-extrabold text-uf-danger">بث مباشر الآن</p>
                  <h3 className="truncate text-sm font-black text-uf-ink">{s.title}</h3>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-uf-surface px-3 py-1 text-[11px] font-bold text-uf-danger ring-1 ring-uf-danger/30">
                  ينتهي بعد {formatCountdown(endMs - nowMs)}
                </span>
                {link ? (
                  <a
                    href={link.zoomLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-uf-danger-solid px-4 py-2 text-xs font-extrabold text-white transition hover:bg-uf-danger-solid"
                  >
                    🎥 انضم للبث على Zoom
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void fetchLink(s.id, true)}
                    disabled={loading}
                    className="rounded-xl bg-uf-danger-solid px-4 py-2 text-xs font-extrabold text-white transition hover:bg-uf-danger-solid disabled:opacity-60"
                  >
                    {loading ? "جاري تجهيز الرابط..." : error ? "إعادة المحاولة" : "انضم للبث"}
                  </button>
                )}
              </div>
            </div>
            {link?.passcode && (
              <p className="mt-2 text-[11px] font-bold text-uf-ink-2">
                كلمة سر الزوم:{" "}
                <span
                  dir="ltr"
                  className="rounded-md bg-uf-surface-muted px-2 py-0.5 font-mono text-uf-ink"
                >
                  {link.passcode}
                </span>
              </p>
            )}
            {error && !link && (
              <p className="mt-2 rounded-xl bg-uf-danger-soft px-3 py-2 text-[11px] font-semibold text-uf-danger">
                {error}
              </p>
            )}
          </div>
        );
      })}

      {upcoming.length > 0 && (
        <div className="rounded-uf-xl border border-uf-brand/25 bg-uf-brand-soft/50 p-4">
          <p className="text-xs font-extrabold text-uf-brand-ink">📅 جلسات بث مباشر قادمة</p>
          <ul className="mt-2 space-y-2">
            {upcoming.slice(0, 5).map((s) => {
              const startMs = new Date(s.start_at).getTime();
              const link = links[s.id];
              const loading = loadingId === s.id;
              const error = errors[s.id];
              return (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-uf-surface px-3 py-2.5 ring-1 ring-uf-brand/20"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-uf-ink">{s.title}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-uf-ink-3">
                      {formatCairoDateTime(s.start_at)} • يبدأ بعد{" "}
                      {formatCountdown(startMs - nowMs)}
                    </p>
                    {error && !link && (
                      <p className="mt-1 text-[11px] font-semibold text-uf-danger">{error}</p>
                    )}
                  </div>
                  {canJoinAnytime &&
                    (link ? (
                      <a
                        href={link.zoomLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-3 py-1.5 text-[11px] font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft"
                      >
                        فتح رابط الزوم (معاينة)
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void fetchLink(s.id, true)}
                        disabled={loading}
                        className="shrink-0 rounded-xl border border-uf-brand/25 bg-uf-surface px-3 py-1.5 text-[11px] font-extrabold text-uf-brand-ink hover:bg-uf-brand-soft disabled:opacity-60"
                      >
                        {loading ? "..." : "عرض الرابط (معاينة)"}
                      </button>
                    ))}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] font-semibold text-uf-ink-3">
            🔒 رابط الزوم مش هيظهر غير وقت ما البث يبدأ — وللطلبة المشتركين في الكورس بس.
          </p>
        </div>
      )}
    </div>
  );
}
