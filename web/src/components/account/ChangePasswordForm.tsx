"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/app/actions/profile";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

const labelCls = "mb-1.5 block text-[13px] font-bold text-uf-ink";

export default function ChangePasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    if (!current) {
      setError("اكتب كلمة المرور الحالية");
      return;
    }
    if (next !== confirm) {
      setError("كلمتين المرور الجديدتين مش متطابقين");
      return;
    }
    startTransition(async () => {
      const res = await changePasswordAction(current, next);
      if (!res.ok) {
        setError(res.error ?? "تعذر تغيير كلمة المرور");
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setSaved(true);
    });
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6"
    >
      <h2 className="text-lg font-extrabold text-uf-ink">تغيير كلمة المرور</h2>
      <p className="mt-1 text-xs font-semibold text-uf-ink-3">اختار كلمة المرور اللي تناسبك.</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="pwd-current" className={labelCls}>
            كلمة المرور الحالية
          </label>
          <Input
            id="pwd-current"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            placeholder="••••••••"
            dir="ltr"
            autoComplete="current-password"
          />
        </div>
        <div>
          <label htmlFor="pwd-next" className={labelCls}>
            الجديدة
          </label>
          <Input
            id="pwd-next"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            placeholder="اكتب كلمة المرور الجديدة"
            dir="ltr"
            autoComplete="new-password"
          />
        </div>
        <div>
          <label htmlFor="pwd-confirm" className={labelCls}>
            تأكيد الجديدة
          </label>
          <Input
            id="pwd-confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="اكتبها تاني"
            dir="ltr"
            autoComplete="new-password"
          />
        </div>
      </div>

      {error && (
        <p
          role="alert"
          aria-live="polite"
          className="mt-4 rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-2.5 text-sm font-semibold text-uf-danger"
        >
          {error}
        </p>
      )}
      {saved && (
        <p
          role="status"
          aria-live="polite"
          className="mt-4 rounded-uf-lg border border-uf-success/25 bg-uf-success-soft px-4 py-2.5 text-sm font-semibold text-uf-success"
        >
          تم تغيير كلمة المرور ✅ استخدمها في الدخول الجاي.
        </p>
      )}

      <Button type="submit" loading={pending} disabled={pending} className="mt-5 min-h-[44px]">
        {pending ? "جاري التغيير..." : "تغيير كلمة المرور"}
      </Button>
    </form>
  );
}
