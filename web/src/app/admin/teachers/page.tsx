import { connection } from "next/server";
import { getAdminTeachers } from "@/lib/services/dashboard-queries";
import { approveTeacherAction, updateCommissionAction } from "@/app/admin/actions";

type Search = Promise<{ msg?: string; err?: string }>;

export default async function AdminTeachersPage({ searchParams }: { searchParams: Search }) {
  await connection();
  const { msg, err } = await searchParams;
  const teachers = await getAdminTeachers();
  const sorted = [...teachers].sort((a, b) => Number(a.is_approved) - Number(b.is_approved));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-black text-uf-ink">المدرسون</h2>
        <p className="mt-1 text-sm text-uf-ink-3">
          اعتمد المدرسين الجدد، وحدّد نسبة عمولة المنصة لكل مدرس (الافتراضي 20%). النسبة الجديدة
          بتطبّق على الطلبات الجديدة فقط.
        </p>
      </div>

      {msg && (
        <p className="rounded-xl bg-uf-teal-soft px-4 py-3 text-sm font-semibold text-uf-teal-ink">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-xl bg-uf-danger-soft px-4 py-3 text-sm font-semibold text-uf-danger">
          {err}
        </p>
      )}

      {sorted.length === 0 ? (
        <div className="rounded-uf-xl border border-dashed border-uf-border bg-uf-surface p-10 text-center text-sm text-uf-ink-3">
          لسه مفيش مدرسين مسجلين.
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((t) => (
            <li key={t.id} className="rounded-uf-xl border border-uf-border bg-uf-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-uf-brand to-uf-teal font-black text-white">
                      {t.full_name.slice(0, 1)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-uf-ink">{t.full_name}</span>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${t.is_approved ? "bg-uf-teal-soft text-uf-teal-ink" : "bg-uf-gold-soft text-uf-warning"}`}
                        >
                          {t.is_approved ? "معتمد" : "مستني الاعتماد"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-uf-ink-3">
                        {t.subject ?? "بدون مادة"}
                        {t.experience_years ? ` • ${t.experience_years} سنة خبرة` : ""}
                        {t.email ? ` • ${t.email}` : ""}
                      </div>
                    </div>
                  </div>
                  {t.bio && <p className="mt-2 text-xs leading-6 text-uf-ink-3">{t.bio}</p>}
                  <div className="mt-2 text-[11px] font-semibold text-uf-ink-3">
                    استلام الأرباح: {t.payout_method ?? "—"}{" "}
                    {t.payout_details ? `• ${t.payout_details}` : ""}
                  </div>
                </div>

                <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
                  {!t.is_approved ? (
                    <form action={approveTeacherAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="teacherId" value={t.id} />
                      <input type="hidden" name="approve" value="1" />
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-uf-ink-3">
                          نسبة العمولة %
                        </label>
                        <input
                          name="commissionRate"
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          defaultValue={t.commission_rate}
                          dir="ltr"
                          className="w-24 rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2 text-xs outline-none focus:border-uf-brand focus:bg-uf-surface"
                        />
                      </div>
                      <button
                        type="submit"
                        className="rounded-xl bg-uf-teal px-4 py-2 text-xs font-extrabold text-white hover:bg-uf-teal"
                      >
                        اعتماد المدرس
                      </button>
                    </form>
                  ) : (
                    <>
                      <form
                        action={updateCommissionAction}
                        className="flex flex-wrap items-end gap-2"
                      >
                        <input type="hidden" name="teacherId" value={t.id} />
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-uf-ink-3">
                            نسبة العمولة %
                          </label>
                          <input
                            name="commissionRate"
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            defaultValue={t.commission_rate}
                            dir="ltr"
                            className="w-24 rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2 text-xs outline-none focus:border-uf-brand focus:bg-uf-surface"
                          />
                        </div>
                        <button
                          type="submit"
                          className="rounded-xl bg-uf-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-uf-brand-hover"
                        >
                          حفظ النسبة
                        </button>
                      </form>
                      <form action={approveTeacherAction}>
                        <input type="hidden" name="teacherId" value={t.id} />
                        <input type="hidden" name="approve" value="0" />
                        <input type="hidden" name="commissionRate" value={t.commission_rate} />
                        <button
                          type="submit"
                          className="rounded-xl border border-uf-danger/25 px-4 py-2 text-xs font-bold text-uf-danger hover:bg-uf-danger-soft"
                        >
                          إيقاف الاعتماد
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
