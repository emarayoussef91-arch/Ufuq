"use client";

import { useState, useTransition } from "react";
import { updateProfileAction } from "@/app/actions/profile";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

type Props = {
  fullName: string;
  phone: string;
  guardianPhone: string;
  email: string;
  role: string;
};

const labelCls = "mb-1.5 block text-[13px] font-bold text-uf-ink";

export default function ProfileForm({ fullName, phone, guardianPhone, email, role }: Props) {
  const [name, setName] = useState(fullName);
  const [tel, setTel] = useState(phone);
  const [guardian, setGuardian] = useState(guardianPhone);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const fd = new FormData();
    fd.set("fullName", name);
    fd.set("phone", tel);
    if (role === "student") fd.set("guardianPhone", guardian);
    startTransition(async () => {
      const res = await updateProfileAction(fd);
      if (!res.ok) {
        setError(res.error ?? "تعذر الحفظ");
        return;
      }
      setSaved(true);
    });
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-uf-2xl border border-uf-border bg-uf-surface p-5 shadow-uf-sm sm:p-6"
    >
      <h2 className="text-lg font-extrabold text-uf-ink">البيانات الأساسية</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-name" className={labelCls}>
            الاسم الكامل
          </label>
          <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="profile-phone" className={labelCls}>
            رقم الموبايل
          </label>
          <Input
            id="profile-phone"
            value={tel}
            onChange={(e) => setTel(e.target.value)}
            dir="ltr"
            placeholder="01xxxxxxxxx"
          />
        </div>
        {role === "student" && (
          <div>
            <label htmlFor="profile-guardian" className={labelCls}>
              رقم موبايل ولي الأمر
            </label>
            <Input
              id="profile-guardian"
              value={guardian}
              onChange={(e) => setGuardian(e.target.value)}
              dir="ltr"
              placeholder="01xxxxxxxxx"
            />
          </div>
        )}
        <div>
          <label htmlFor="profile-email" className={labelCls}>
            البريد الإلكتروني
          </label>
          <Input
            id="profile-email"
            value={email || "—"}
            disabled
            dir="ltr"
            className="cursor-not-allowed bg-uf-surface-muted text-uf-ink-3"
          />
        </div>
        <div>
          <label htmlFor="profile-role" className={labelCls}>
            نوع الحساب
          </label>
          <Input
            id="profile-role"
            value={role === "admin" ? "إدارة" : role === "teacher" ? "مدرس" : "طالب"}
            disabled
            className="cursor-not-allowed bg-uf-surface-muted text-uf-ink-3"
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
          تم حفظ البيانات ✅
        </p>
      )}
      <Button type="submit" loading={pending} disabled={pending} className="mt-5 min-h-[44px]">
        {pending ? "جاري الحفظ..." : "حفظ التعديلات"}
      </Button>
    </form>
  );
}
