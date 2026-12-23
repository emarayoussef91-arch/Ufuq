import { connection } from "next/server";
import { getAdminTeachers } from "@/lib/dashboard-queries";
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
        <h2 className="text-xl font-black text-slate-900">المدرسون</h2>
        <p className="mt-1 text-sm text-slate-500">
          اعتمد المدرسين الجدد، وحدّد نسبة عمولة المنصة لكل مدرس (الافتراضي 20%). النسبة الجديدة بتطبّق على الطلبات الجديدة فقط.
        </p>
      </div>

      {msg && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{msg}</p>}
      {err && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{err}</p>}

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          لسه مفيش مدرسين مسجلين.
        </div>
      ) : (
        <ul className="space-y-3">
          {sorted.map((t) => (
            <li key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 font-black text-white">
                      {t.full_name.slice(0, 1)}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900">{t.full_name}</span>
                        <span className={`rounded-lg px-2 py-0.5 text-[11px] font-extrabold ${t.is_approved ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                          {t.is_approved ? "معتمد" : "مستني الاعتماد"}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-slate-500">
                        {t.subject ?? "بدون مادة"}{t.experience_years ? ` • ${t.experience_years} سنة خبرة` : ""}{t.email ? ` • ${t.email}` : ""}
                      </div>
                    </div>
                  </div>
                  {t.bio && <p className="mt-2 text-xs leading-6 text-slate-500">{t.bio}</p>}
                  <div className="mt-2 text-[11px] font-semibold text-slate-400">
                    استلام الأرباح: {t.payout_method ?? "—"} {t.payout_details ? `• ${t.payout_details}` : ""}
                  </div>
                </div>

                <div className="flex w-full flex-wrap items-end gap-2 sm:w-auto">
                  {!t.is_approved ? (
                    <form action={approveTeacherAction} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="teacherId" value={t.id} />
                      <input type="hidden" name="approve" value="1" />
                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-500">نسبة العمولة %</label>
                        <input
                          name="commissionRate"
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          defaultValue={t.commission_rate}
                          dir="ltr"
                          className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                        />
                      </div>
                      <button type="submit" className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-600">
                        اعتماد المدرس
                      </button>
                    </form>
                  ) : (
                    <>
                      <form action={updateCommissionAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="teacherId" value={t.id} />
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-500">نسبة العمولة %</label>
                          <input
                            name="commissionRate"
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            defaultValue={t.commission_rate}
                            dir="ltr"
                            className="w-24 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-brand focus:bg-white"
                          />
                        </div>
                        <button type="submit" className="rounded-xl bg-brand px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-dark">
                          حفظ النسبة
                        </button>
                      </form>
                      <form action={approveTeacherAction}>
                        <input type="hidden" name="teacherId" value={t.id} />
                        <input type="hidden" name="approve" value="0" />
                        <input type="hidden" name="commissionRate" value={t.commission_rate} />
                        <button type="submit" className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50">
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
