"use client";

import { useState } from "react";
import { addQuestionAction } from "@/app/teacher/actions";

const letters = ["أ", "ب", "ج", "د"];

export default function QuizQuestionForm({ quizId }: { quizId: string }) {
  const [type, setType] = useState<"mcq" | "essay">("mcq");

  return (
    <form action={addQuestionAction} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
      <input type="hidden" name="quizId" value={quizId} />

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">نوع السؤال *</label>
        <div className="grid gap-2 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
              type === "mcq"
                ? "border-brand bg-indigo-50/70 text-brand"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            <input
              type="radio"
              name="questionType"
              value="mcq"
              checked={type === "mcq"}
              onChange={() => setType("mcq")}
              className="h-4 w-4 accent-indigo-600"
            />
            <span>🔘 اختيار من متعدد (تصحيح تلقائي)</span>
          </label>
          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${
              type === "essay"
                ? "border-violet-500 bg-violet-50/70 text-violet-700"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            <input
              type="radio"
              name="questionType"
              value="essay"
              checked={type === "essay"}
              onChange={() => setType("essay")}
              className="h-4 w-4 accent-violet-600"
            />
            <span>✍️ مقالي (الطالب يكتب أو يرفع PDF/صورة — تصحيح يدوي)</span>
          </label>
        </div>
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">نص السؤال *</label>
        <textarea
          name="questionText"
          required
          rows={2}
          placeholder={type === "essay" ? "مثال: اشرح الفرق بين ... مع ذكر مثال" : "مثال: ما هي مشتقة الدالة x²؟"}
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
          {type === "essay" ? "إضافة السؤال المقالي" : "إضافة السؤال"}
        </button>
      </div>
    </form>
  );
}
