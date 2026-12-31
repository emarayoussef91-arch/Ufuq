"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updatePasswordAction } from "@/app/actions/auth";
import { roleHome } from "@/lib/demo/demo-auth";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";

export default function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("كلمتين المرور مش متطابقين");
      return;
    }
    startTransition(async () => {
      const res = await updatePasswordAction(password);
      if (!res.ok) {
        setError(res.error ?? "تعذر تغيير كلمة المرور");
        return;
      }
      router.push(roleHome(res.role ?? "student"));
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="reset-password" className="mb-1.5 block text-[13px] font-bold text-uf-ink">
          كلمة المرور الجديدة
        </label>
        <Input
          id="reset-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="اكتب كلمة المرور الجديدة"
          dir="ltr"
          autoComplete="new-password"
          invalid={Boolean(error)}
        />
      </div>
      <div>
        <label htmlFor="reset-confirm" className="mb-1.5 block text-[13px] font-bold text-uf-ink">
          تأكيد كلمة المرور
        </label>
        <Input
          id="reset-confirm"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="اكتبها تاني"
          dir="ltr"
          autoComplete="new-password"
          invalid={Boolean(error)}
        />
      </div>
      {error && (
        <p
          role="alert"
          aria-live="polite"
          className="rounded-uf-lg border border-uf-danger/20 bg-uf-danger-soft px-4 py-2.5 text-sm font-semibold text-uf-danger"
        >
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        fullWidth
        loading={pending}
        disabled={pending}
        className="min-h-[48px]"
      >
        {pending ? "جاري الحفظ..." : "حفظ كلمة المرور والدخول"}
      </Button>
    </form>
  );
}
