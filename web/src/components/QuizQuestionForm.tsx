"use client";

import { useState } from "react";
import { addQuestionAction } from "@/app/teacher/actions";

const letters = ["أ", "ب", "ج", "د"];

type QuestionKind = "mcq" | "true_false" | "essay";

export default function QuizQuestionForm({ quizId }: { quizId: string }) {
  const [type, setType] = useState<QuestionKind>("mcq");

  const typeCard = (kind: QuestionKind, activeCls: string, label: string) => (
    <label
      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
        type === kind ? activeCls : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
      }`}
    >
      <input
        type="radio"
        name="questionType"
        value={kind}
        checked={type === kind}
        onChange={() => setType(kind)}
        className="h-4 w-4 accent-indigo-600"
      />
      <span>{label}</span>
    </label>
  );

  return (
    <form action={addQuestionAction} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
      <input type="hidden" name="quizId" value={quizId} />

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">نوع السؤال *</label>
        <div className="grid gap-2 sm:grid-cols-3">
          {typeCard("mcq", "border-brand bg-indigo-50/70 text-brand", "🔘 اختيار من متعدد (تصحيح تلقائي)")}
          {typeCard("true_false", "border-emerald-500 bg-emerald-50/70 text-emerald-700", "✅ صح أو خطأ (تصحيح تلقائي)")}
          {typeCard("essay", "border-violet-500 bg-violet-50/70 text-violet-700", "✍️ مقالي (تصحيح يدوي)")}
        </div>
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">نص السؤال *</label>
        <textarea
          name="questionText"
          required
          rows={2}
          placeholder={
            type === "essay"
              ? "مثال: اشرح الفرق بين ... مع ذكر مثال"
              : type === "true_false"
                ? "مثال: مشتقة الدالة x² هي 2x"
                : "مثال: ما هي مشتقة الدالة x²؟"
          }
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 outline-none focus:border-brand"
        />
      </div>

      {type === "mcq" ? (
        <>
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <label className="mb-1 block text-xs font-bold text-slate-600">
                الاختيار {letters[i]} {i < 2 ? "*" : "(اختياري)"}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="correctOption"
                  value={i}
                  defaultChecked={i === 0}
                  title="حدد دي كإجابة صحيحة"
                  className="h-4 w-4 shrink-0 accent-emerald-600"
                />
                <input
                  name={`option${i}`}
                  required={i < 2}
                  placeholder={i === 0 ? "الإجابة الصحيحة" : `الاختيار ${letters[i]}`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                />
              </div>
            </div>
          ))}
          <p className="text-[11px] font-semibold text-slate-400 sm:col-span-2">
            ⚠️ علّم الدايرة اللي جنب الإجابة الصحيحة. لازم اختيارين على الأقل، ولو هتستخدم 3 أو 4 اختيارات املأهم بالترتيب من غير فراغ في النص.
          </p>
        </>
      ) : type === "true_false" ? (
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold text-slate-600">الإجابة الصحيحة *</label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 transition has-checked:border-emerald-400 has-checked:bg-emerald-50/70 has-checked:text-emerald-700">
              <input type="radio" name="correctOption" value={0} defaultChecked className="h-4 w-4 accent-emerald-600" />
              <span>✓ العبارة صحيحة (صح)</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-extrabold text-slate-700 transition has-checked:border-rose-400 has-checked:bg-rose-50/70 has-checked:text-rose-700">
              <input type="radio" name="correctOption" value={1} className="h-4 w-4 accent-rose-600" />
              <span>✗ العبارة خاطئة (خطأ)</span>
            </label>
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-400">
            الطالب هيشوف اختيارين بس: «صح» و«خطأ» — والتصحيح بيتم تلقائيًا على السيرفر.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-[11px] font-semibold leading-6 text-violet-800 sm:col-span-2">
          ✍️ الطالب هيقدر يكتب إجابته في خانة واسعة، وكمان يقدر يرفع صورة من تصوير الحل أو ملف PDF (حد أقصى 10 ميجا للملف).
          <br />
          بعد التسليم هتلاقي إجابة الطالب والملف في «نتائج الطلبة» تحت — تديله الدرجة وتضغط «إظهار النتيجة للطالب».
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-600">درجة السؤال</label>
        <input
          name="points"
          type="number"
          min={0.5}
          step={0.5}
          defaultValue={type === "essay" ? 5 : 1}
          key={type}
          dir="ltr"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
        />
      </div>
      <div className="flex items-end">
        <button
          type="submit"
          className="rounded-xl bg-brand px-5 py-2.5 text-xs font-extrabold text-white hover:bg-brand-dark"
        >
          {type === "essay" ? "إضافة السؤال المقالي" : type === "true_false" ? "إضافة سؤال صح/خطأ" : "إضافة السؤال"}
        </button>
      </div>
    </form>
  );
}
