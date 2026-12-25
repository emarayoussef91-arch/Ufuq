import { toCairoLocalInput } from "@/lib/format";

const baseInput =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none focus:border-brand focus:bg-white";
const whiteInput =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand";

export type AssignmentFieldDefaults = {
  title?: string;
  description?: string | null;
  dueAt?: string | null;
  maxGrade?: number;
  isPublished?: boolean;
  attachment_url?: string | null;
};

/**
 * حقول فورم الواجب المشتركة بين المدرس والأدمن (بدون <form> — الصفحة هي اللي بتحط الفورم والأزرار).
 * الحقول: title, description, dueAt, maxGrade, attachmentFile, attachmentLink, removeAttachment (اختياري), isPublished.
 */
export default function AssignmentFormFields({
  defaults = {},
  existingAttachment = false,
  attachmentOpenHref = null,
  whiteInputs = false,
}: {
  defaults?: AssignmentFieldDefaults;
  /** يعرض شريط المرفق الحالي + خيار «حذف المرفق الحالي» (للتعديل) */
  existingAttachment?: boolean;
  /** رابط مؤقت/خارجي لفتح المرفق الحالي */
  attachmentOpenHref?: string | null;
  /** خلفيات الحقول بيضاء (للفورم جوه بطاقة رمادية) */
  whiteInputs?: boolean;
}) {
  const inputCls = whiteInputs ? whiteInput : baseInput;
  const maxGrade = Number(defaults.maxGrade ?? 100);
  const attachmentUrl = defaults.attachment_url ?? null;
  const isExternalLink = Boolean(attachmentUrl && /^https?:\/\//i.test(attachmentUrl));

  return (
    <>
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">عنوان الواجب *</label>
        <input
          name="title"
          required
          maxLength={200}
          defaultValue={defaults.title ?? ""}
          placeholder="مثال: واجب الوحدة الأولى — تمارين الكتاب"
          className={inputCls}
        />
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">تعليمات / وصف الواجب</label>
        <textarea
          name="description"
          rows={whiteInputs ? 3 : 4}
          maxLength={5000}
          defaultValue={defaults.description ?? ""}
          placeholder="اكتب للطلبة المطلوب منهم في الواجب ده بالتفصيل..."
          className={`${inputCls} leading-7`}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-600">
          آخر موعد للتسليم — بتوقيت القاهرة (اختياري)
        </label>
        <input
          name="dueAt"
          type="datetime-local"
          defaultValue={toCairoLocalInput(defaults.dueAt ?? null)}
          dir="ltr"
          className={inputCls}
        />
        <p className="mt-1 text-[11px] font-semibold text-slate-400">سيبه فاضي = من غير موعد تسليم.</p>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-slate-600">الدرجة العظمى (من كام) *</label>
        <input
          name="maxGrade"
          type="number"
          min={1}
          max={1000}
          step="0.5"
          required
          defaultValue={maxGrade}
          dir="ltr"
          className={inputCls}
        />
        {existingAttachment && (
          <p className="mt-1 text-[11px] font-semibold text-slate-400">
            مش مسموح تقلّل الدرجة العظمى عن درجة أي تسليم متصحح بالفعل.
          </p>
        )}
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-bold text-slate-600">
          مرفق الواجب (اختياري) — PDF/صورة (أقصى حجم 10 ميجا) أو رابط خارجي
        </label>
        {existingAttachment && attachmentUrl && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2">
            {attachmentOpenHref ? (
              <a
                href={attachmentOpenHref}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-extrabold text-brand hover:underline"
              >
                📎 فتح المرفق الحالي {isExternalLink ? "(رابط خارجي)" : "(ملف)"}
              </a>
            ) : (
              <span className="text-xs font-semibold text-slate-500">📎 فيه مرفق محفوظ حاليًا</span>
            )}
            <label className="flex items-center gap-2 text-xs font-bold text-rose-600">
              <input type="checkbox" name="removeAttachment" className="h-4 w-4 accent-rose-600" />
              حذف المرفق الحالي
            </label>
          </div>
        )}
        <input
          type="file"
          name="attachmentFile"
          accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          className={`block w-full cursor-pointer rounded-xl border border-slate-200 text-xs font-semibold text-slate-500 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-indigo-50 file:px-4 file:py-2.5 file:text-xs file:font-extrabold file:text-brand hover:file:bg-indigo-100 ${
            whiteInputs ? "bg-white" : "bg-slate-50"
          }`}
        />
        <input
          name="attachmentLink"
          type="url"
          maxLength={1000}
          dir="ltr"
          placeholder={
            existingAttachment
              ? "أو حط رابط مرفق جديد https://... (استبدل المرفق الحالي)"
              : "أو حط رابط المرفق https://... (مثال: Google Drive)"
          }
          className={`mt-2 ${inputCls}`}
        />
        <p className="mt-1 text-[11px] font-semibold text-slate-400">
          ارفع ملف أو حط رابط — مش الاتنين مع بعض. أي ملف/رابط جديد بيستبدل المرفق الحالي (لو موجود)، والطلبة المشتركين بس
          هيعرفوا يفتحوه.
        </p>
      </div>

      <label className="flex items-start gap-2 text-xs font-bold leading-6 text-slate-600 sm:col-span-2">
        <input
          type="checkbox"
          name="isPublished"
          defaultChecked={defaults.isPublished ?? true}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          {existingAttachment
            ? "نشر الواجب للطلبة (لو شلتها الواجب بيرجع مسودة ومش هيظهر للطلبة)"
            : "نشر الواجب للطلبة فورًا (سيبه فاضي لو لسه بتجهز التعليمات)"}
        </span>
      </label>
    </>
  );
}
