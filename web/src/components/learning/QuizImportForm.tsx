"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { importQuestionsAction, parseImportFileAction } from "@/app/teacher/actions";
import {
  DEFAULT_POINTS,
  MAX_IMPORT_FILE_BYTES,
  importFileExtension,
  parseQuestionsFromText,
  validateImportDraft,
  type ImportDraft,
  type ImportQuestionType,
} from "@/lib/utils/quiz-import";

type DraftRow = ImportDraft & { key: string };

const LETTERS = ["أ", "ب", "ج", "د"];

const TYPE_LABELS: Record<ImportQuestionType, string> = {
  mcq: "🔘 اختيار من متعدد",
  true_false: "✅ صح أو خطأ",
  essay: "✍️ مقالي",
};

const inputCls =
  "w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2 text-sm outline-none transition focus:border-uf-brand focus:ring-2 focus:ring-uf-brand/20";

function stripKey(row: DraftRow): ImportDraft {
  return {
    question_type: row.question_type,
    question_text: row.question_text,
    options: row.options,
    correct_option: row.correct_option,
    points: row.points,
  };
}

export default function QuizImportForm({ quizId }: { quizId: string }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const keyRef = useRef(0);

  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [pasteText, setPasteText] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [parsing, setParsing] = useState(false);
  const [saving, startSaving] = useTransition();

  const nextKey = () => {
    keyRef.current += 1;
    return `draft-${keyRef.current}`;
  };

  const appendDrafts = (incoming: ImportDraft[]) => {
    if (incoming.length === 0) return;
    setDrafts((prev) => [...prev, ...incoming.map((d) => ({ ...d, key: nextKey() }))]);
  };

  const updateDraft = (key: string, patch: Partial<ImportDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  };

  const removeDraft = (key: string) => {
    setDrafts((prev) => prev.filter((d) => d.key !== key));
  };

  const changeType = (row: DraftRow, next: ImportQuestionType) => {
    if (row.question_type === next) return;
    let options: string[] = [];
    if (next === "mcq") options = ["", "", "", ""];
    else if (next === "true_false") options = ["صح", "خطأ"];
    const points =
      row.points === DEFAULT_POINTS[row.question_type] ? DEFAULT_POINTS[next] : row.points;
    updateDraft(row.key, {
      question_type: next,
      options,
      correct_option: 0,
      points,
    });
  };

  const setOption = (row: DraftRow, index: number, value: string) => {
    const options = [0, 1, 2, 3].map((i) => (i === index ? value : (row.options[i] ?? "")));
    updateDraft(row.key, { options });
  };

  async function handleFile(file: File | null) {
    setError("");
    setNotice("");
    setParseErrors([]);
    if (!file) return;

    if (!importFileExtension(file.name)) {
      setError(
        "نوع الملف مش مدعوم — استخدم Word (.docx) أو Excel (.xlsx/.xls/.csv) أو PDF أو نص (.txt).",
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setError(
        `حجم الملف أكبر من ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} ميجا — قسّمه على أكتر من ملف.`,
      );
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setParsing(true);
    try {
      const fd = new FormData();
      fd.set("quizId", quizId);
      fd.set("file", file);
      const res = await parseImportFileAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setParseErrors(res.errors);
      appendDrafts(res.drafts);
      if (res.drafts.length === 0) {
        setError(
          "مقدرناش نطلع أسئلة من الملف ده — اتأكد إن الأسئلة مكتوبة بصيغة واضحة (شوف تعليمات الصيغ تحت) أو الصقهم كنص.",
        );
      } else {
        setNotice(
          `تم قراءة ${res.drafts.length} سؤال من «${res.fileName}» — راجعهم وعدّل اللي محتاج تعديل قبل الحفظ.`,
        );
      }
    } catch (err) {
      console.error("parse import file failed:", err);
      setError("حصلت مشكلة وإحنا بنقرا الملف — جرّب تاني.");
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleParsePaste() {
    setError("");
    setNotice("");
    setParseErrors([]);
    if (!pasteText.trim()) {
      setError("الصق نص الأسئلة الأول");
      return;
    }
    const res = parseQuestionsFromText(pasteText);
    setParseErrors(res.errors);
    appendDrafts(res.drafts);
    if (res.drafts.length === 0) {
      setError(
        "مقدرناش نطلع أسئلة من النص ده — اتأكد من الصيغة أو استخدم الجدول (نوع السؤال | السؤال | الاختيارات | الإجابة | الدرجة).",
      );
      return;
    }
    setPasteText("");
    setNotice(
      `تم قراءة ${res.drafts.length} سؤال من النص — راجعهم وعدّل اللي محتاج تعديل قبل الحفظ.`,
    );
  }

  function handleSave() {
    setError("");
    setNotice("");
    if (drafts.length === 0) return;
    if (invalidCount > 0) {
      setError(`فيه ${invalidCount} سؤال محتاج تعديل — بص على الأسئلة المعلّمة بالأحمر تحت.`);
      return;
    }
    startSaving(async () => {
      try {
        const res = await importQuestionsAction({ quizId, drafts: drafts.map(stripKey) });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setDrafts([]);
        setParseErrors([]);
        setNotice(`تم حفظ ${res.inserted} سؤال ✅ — هتلاقيهم في قائمة الأسئلة فوق.`);
        router.refresh();
      } catch (err) {
        console.error("import questions failed:", err);
        setError("تعذر حفظ الأسئلة — جرّب تاني.");
      }
    });
  }

  const validations = drafts.map((d) => validateImportDraft(d));
  const invalidCount = validations.filter((v) => !v.ok).length;
  const validCount = drafts.length - invalidCount;
  const totalPoints = drafts.reduce(
    (sum, d) => (Number.isFinite(Number(d.points)) ? sum + Number(d.points) : sum),
    0,
  );
  const busy = parsing || saving;

  return (
    <div className="mt-4 space-y-4">
      {/* رفع الملف + القالب */}
      <div className="grid gap-3 rounded-uf-xl border border-uf-border bg-uf-surface-muted p-4 md:grid-cols-[1fr_auto]">
        <div>
          <label
            htmlFor={`import-file-${quizId}`}
            className="mb-1.5 block text-xs font-bold text-uf-ink-2"
          >
            ارفع ملف أسئلة (Word .docx / Excel .xlsx أو .xls أو .csv / PDF / نص .txt)
          </label>
          <input
            ref={fileInputRef}
            id={`import-file-${quizId}`}
            type="file"
            accept=".xlsx,.xls,.csv,.docx,.pdf,.txt"
            disabled={busy || drafts.length >= 300}
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
            className="block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface text-xs font-semibold text-uf-ink-2 file:mr-3 file:cursor-pointer file:border-0 file:bg-uf-brand file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-white hover:file:bg-uf-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          />
          <p className="mt-1.5 text-[11px] font-semibold leading-5 text-uf-ink-3">
            {parsing
              ? "⏳ جاري قراءة الملف وتحليل الأسئلة..."
              : `أقصى حجم ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} ميجا • PDF لازم يكون فيه نص (مش صور ممسوحة ضوئيًا) • تقدر ترفع أكتر من ملف أو تضيف نص ملصوق والكل بيتجمع في المعاينة.`}
          </p>
        </div>
        <div className="flex flex-col items-stretch justify-center gap-2">
          <a
            href="/teacher/quizzes/template"
            download
            className="rounded-xl border border-uf-brand/25 bg-uf-brand-soft px-4 py-2.5 text-center text-xs font-extrabold text-uf-brand-ink transition hover:bg-uf-brand-soft"
          >
            ⬇️ تحميل قالب Excel جاهز
          </a>
          <span className="text-center text-[10px] font-semibold text-uf-ink-3">
            الأعمدة: نوع السؤال | نص السؤال | اختيار أ | اختيار ب | اختيار ج | اختيار د | الإجابة
            الصحيحة | الدرجة
          </span>
        </div>
      </div>

      {/* لصق النص */}
      <details className="rounded-uf-xl border border-uf-border bg-uf-surface p-4">
        <summary className="cursor-pointer select-none text-xs font-extrabold text-uf-brand-ink hover:underline">
          📋 أو الصق الأسئلة كنص / جدول من Excel
        </summary>
        <div className="mt-3 space-y-2">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={6}
            dir="auto"
            placeholder={`مثال 1 (نص):
1) ما هي عاصمة مصر؟
أ) القاهرة
ب) الإسكندرية
ج) الجيزة
الإجابة: أ
الدرجة: 2

2) الماء يغلي عند 100 درجة
الإجابة: صح

مثال 2 (جدول من Excel): الصق الصفوف بأعمدتها هنا مباشرة.`}
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-3 py-2.5 text-xs leading-6 text-uf-ink-2 outline-none focus:border-uf-brand focus:bg-uf-surface"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleParsePaste}
              disabled={busy}
              className="rounded-xl bg-uf-brand px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-uf-brand-hover disabled:opacity-60"
            >
              تحليل النص وإضافته للمعاينة
            </button>
            <span className="text-[11px] font-semibold text-uf-ink-3">
              الأسئلة ممكن تكون مرقّمة 1) / 2. أو تبدأ بـ «س:» — والاختيارات أ) ب) ج) د) أو - —
              والإجابة «الإجابة: أ» — والدرجة «الدرجة: 2».
            </span>
          </div>
        </div>
      </details>

      {notice && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl bg-uf-teal-soft px-4 py-3 text-xs font-bold leading-6 text-uf-teal-ink"
        >
          {notice}
        </p>
      )}
      {parseErrors.length > 0 && (
        <div className="rounded-xl border border-uf-warning/25 bg-uf-warning-soft px-4 py-3 text-xs font-semibold leading-6 text-uf-warning">
          <p className="font-extrabold">⚠️ فيه ملاحظات من قراءة الملف (مش هتمنع باقي الأسئلة):</p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {parseErrors.slice(0, 8).map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
          {parseErrors.length > 8 && (
            <p className="mt-1">و{parseErrors.length - 8} ملاحظة كمان...</p>
          )}
        </div>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-uf-danger-soft px-4 py-3 text-xs font-bold leading-6 text-uf-danger"
        >
          ⚠️ {error}
        </p>
      )}

      {/* المعاينة القابلة للتعديل */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-uf-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-4 py-3">
            <div className="text-xs font-extrabold leading-6 text-uf-ink-2">
              👀 معاينة قبل الحفظ: {drafts.length} سؤال • جاهز للحفظ:{" "}
              <span className="text-uf-teal-ink">{validCount}</span> • محتاج تعديل:{" "}
              <span className={invalidCount > 0 ? "text-uf-danger" : "text-uf-ink-3"}>
                {invalidCount}
              </span>{" "}
              • إجمالي الدرجات: {totalPoints.toLocaleString("ar-EG")}
            </div>
            <button
              type="button"
              onClick={() => {
                setDrafts([]);
                setParseErrors([]);
                setError("");
                setNotice("");
              }}
              disabled={saving}
              className="rounded-xl border border-uf-border bg-uf-surface px-3 py-2 text-[11px] font-extrabold text-uf-ink-3 hover:border-uf-danger/25 hover:text-uf-danger disabled:opacity-60"
            >
              🗑️ مسح المعاينة كلها
            </button>
          </div>

          <ol className="space-y-3">
            {drafts.map((row, index) => {
              const validation = validations[index];
              const invalid = !validation.ok;
              const errorText = validation.ok ? "" : validation.error;
              const opts = row.options ?? [];
              return (
                <li
                  key={row.key}
                  className={`rounded-uf-xl border p-4 ${
                    invalid
                      ? "border-uf-danger/25 bg-uf-danger-soft/40"
                      : "border-uf-border bg-uf-surface"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-uf-surface-muted px-2 py-0.5 text-[11px] font-black text-uf-ink-2">
                        سؤال {index + 1}
                      </span>
                      {row.source && (
                        <span className="rounded-lg bg-uf-surface-muted px-2 py-0.5 text-[10px] font-semibold text-uf-ink-3">
                          {row.source}
                        </span>
                      )}
                      {invalid ? (
                        <span className="rounded-lg bg-uf-danger-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-danger">
                          يحتاج تعديل
                        </span>
                      ) : (
                        <span className="rounded-lg bg-uf-teal-soft px-2 py-0.5 text-[10px] font-extrabold text-uf-teal-ink">
                          جاهز ✓
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDraft(row.key)}
                      disabled={saving}
                      className="rounded-lg px-2 py-1 text-[11px] font-extrabold text-uf-danger transition hover:bg-uf-danger-soft hover:underline disabled:opacity-60"
                    >
                      حذف السؤال
                    </button>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
                    <div>
                      <label
                        htmlFor={`qtype-${row.key}`}
                        className="mb-1 block text-[11px] font-bold text-uf-ink-2"
                      >
                        نوع السؤال
                      </label>
                      <select
                        id={`qtype-${row.key}`}
                        value={row.question_type}
                        onChange={(e) => changeType(row, e.target.value as ImportQuestionType)}
                        className={inputCls}
                      >
                        {(Object.keys(TYPE_LABELS) as ImportQuestionType[]).map((t) => (
                          <option key={t} value={t}>
                            {TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor={`points-${row.key}`}
                        className="mb-1 block text-[11px] font-bold text-uf-ink-2"
                      >
                        درجة السؤال
                      </label>
                      <input
                        id={`points-${row.key}`}
                        type="number"
                        min={0.5}
                        max={100}
                        step={0.5}
                        value={Number.isFinite(row.points) ? row.points : ""}
                        onChange={(e) =>
                          updateDraft(row.key, {
                            points: e.target.value === "" ? 0 : Number(e.target.value),
                          })
                        }
                        dir="ltr"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="mt-3">
                    <label
                      htmlFor={`qtext-${row.key}`}
                      className="mb-1 block text-[11px] font-bold text-uf-ink-2"
                    >
                      نص السؤال *
                    </label>
                    <textarea
                      id={`qtext-${row.key}`}
                      value={row.question_text}
                      onChange={(e) => updateDraft(row.key, { question_text: e.target.value })}
                      rows={2}
                      aria-invalid={invalid}
                      dir="auto"
                      className={`${inputCls} leading-6 ${invalid ? "border-uf-danger/25" : ""}`}
                    />
                  </div>

                  {row.question_type === "mcq" && (
                    <div className="mt-3">
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-uf-ink-2">
                        <span>
                          الاختيارات * (2 على الأقل — علّم الدايرة اللي جنب الإجابة الصحيحة)
                        </span>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${row.key}`}
                              value={i}
                              checked={row.correct_option === i}
                              onChange={() => updateDraft(row.key, { correct_option: i })}
                              title={`الإجابة الصحيحة هي الاختيار ${LETTERS[i]}`}
                              aria-label={`الإجابة الصحيحة هي الاختيار ${LETTERS[i]}`}
                              className="h-4 w-4 shrink-0 accent-emerald-600"
                            />
                            <span className="w-5 shrink-0 text-xs font-extrabold text-uf-ink-3">
                              {LETTERS[i]})
                            </span>
                            <input
                              type="text"
                              value={opts[i] ?? ""}
                              onChange={(e) => setOption(row, i, e.target.value)}
                              placeholder={`الاختيار ${LETTERS[i]}${i < 2 ? " *" : " (اختياري)"}`}
                              dir="auto"
                              className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2 text-sm outline-none transition focus:border-uf-brand focus:ring-2 focus:ring-uf-brand/20"
                            />
                          </div>
                        ))}
                      </div>
                      {!opts[0] && !opts[1] && (
                        <p className="mt-1.5 text-[11px] font-semibold text-uf-ink-3">
                          لو الاختيارات الأصلية مش موجودة، اكتب الاختيارات هنا وحدد الصح.
                        </p>
                      )}
                    </div>
                  )}

                  {row.question_type === "true_false" && (
                    <div className="mt-3">
                      <div className="mb-1 text-[11px] font-bold text-uf-ink-2">
                        الإجابة الصحيحة *
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                            row.correct_option === 0
                              ? "border-uf-teal/30 bg-uf-teal-soft text-uf-teal-ink"
                              : "border-uf-border bg-uf-surface text-uf-ink-2"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`correct-${row.key}`}
                            value={0}
                            checked={row.correct_option === 0}
                            onChange={() => updateDraft(row.key, { correct_option: 0 })}
                            className="h-4 w-4 accent-emerald-600"
                          />
                          ✓ العبارة صحيحة (صح)
                        </label>
                        <label
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                            row.correct_option === 1
                              ? "border-uf-danger/25 bg-uf-danger-soft text-uf-danger"
                              : "border-uf-border bg-uf-surface text-uf-ink-2"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`correct-${row.key}`}
                            value={1}
                            checked={row.correct_option === 1}
                            onChange={() => updateDraft(row.key, { correct_option: 1 })}
                            className="h-4 w-4 accent-rose-600"
                          />
                          ✗ العبارة خاطئة (خطأ)
                        </label>
                      </div>
                    </div>
                  )}

                  {row.question_type === "essay" && (
                    <p className="mt-3 rounded-xl border border-uf-brand/25 bg-uf-brand-soft/60 px-3 py-2 text-[11px] font-semibold leading-6 text-uf-brand-ink">
                      ✍️ سؤال مقالي — الطالب يكتب الإجابة و/أو يرفع ملف، وإنت تصححه يدويًا من «نتائج
                      الطلبة».
                    </p>
                  )}

                  {invalid && (
                    <p className="mt-3 rounded-xl bg-uf-danger-soft/70 px-3 py-2 text-[11px] font-extrabold text-uf-danger">
                      ⚠️ {errorText}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-uf-xl border border-uf-border bg-uf-surface p-4">
          <button
            type="button"
            onClick={handleSave}
            disabled={busy || invalidCount > 0}
            className="rounded-xl bg-uf-teal px-5 py-2.5 text-xs font-extrabold text-white shadow-uf-sm transition hover:bg-uf-teal disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "⏳ جاري حفظ الأسئلة..." : `💾 حفظ كل الأسئلة (${drafts.length})`}
          </button>
          {invalidCount > 0 ? (
            <span className="text-[11px] font-bold text-uf-danger">
              صحّح {invalidCount} سؤال بالأحمر الأول عشان تقدر تحفظ.
            </span>
          ) : (
            <span className="text-[11px] font-semibold text-uf-ink-3">
              الحفظ بيضيف كل الأسئلة مرة واحدة لامتحان «{quizId.slice(0, 8)}...» — مش هيتم حفظ حاجة
              قبل ما تضغط الزرار ده.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
