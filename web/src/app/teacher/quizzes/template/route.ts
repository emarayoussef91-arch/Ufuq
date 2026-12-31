import { getSession } from "@/lib/services/auth";
import { IMPORT_TEMPLATE_ROWS } from "@/lib/utils/quiz-import";

export const runtime = "nodejs";

const COLUMN_WIDTHS = [18, 48, 24, 24, 24, 24, 20, 12];

const HELP_LINES: string[][] = [
  ["إزاي تستخدم قالب استيراد الأسئلة في أُفُق؟"],
  [""],
  ["1) املأ شيت «الأسئلة» — كل صف = سؤال واحد، وامسح صفوف الأمثلة الأول."],
  ["2) «نوع السؤال»: اختيار من متعدد / صح/خطأ / مقالي (أو MCQ / True-False / Essay بالإنجليزي)."],
  [
    "3) «الإجابة الصحيحة» لسؤال الاختيار من متعدد: اكتب حرف الاختيار (أ / ب / ج / د) أو نص الإجابة نفسه.",
  ],
  ["4) «الإجابة الصحيحة» لسؤال صح/خطأ: اكتب صح أو خطأ."],
  ["5) «الدرجة»: رقم أكبر من صفر (لو سيبتها فاضية هتتحسب 1 للاختيار وصح/خطأ و5 للمقالي)."],
  [
    "6) الاختيارات: لازم اختيارين على الأقل، ولو استخدمت 3 أو 4 املأهم بالترتيب من غير فراغ في النص.",
  ],
  ["7) السؤال المقالي مش محتاج اختيارات ولا إجابة صحيحة."],
  [""],
  ["بعد ما تحفظ الملف: ارجع لصفحة الامتحان في الموقع، اضغط «استيراد أسئلة بالجملة» وارفع الملف،"],
  ["راجع المعاينة (تقدر تعدّل أو تحذف أي سؤال)، وبعدين اضغط «حفظ كل الأسئلة» مرة واحدة."],
  [""],
  ["ملحوظة: تقدر كمان ترفع ملف Word (.docx) أو PDF فيه نص أو تلصق الأسئلة كنص مباشرة."],
];

export async function GET() {
  const session = await getSession();
  if (!session) return new Response("لازم تسجّل الدخول الأول", { status: 401 });
  if (session.profile.role !== "teacher")
    return new Response("الملف ده للمدرسين فقط", { status: 403 });

  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  workbook.Workbook = { Views: [{ RTL: true }] };

  const questionsSheet = XLSX.utils.aoa_to_sheet(IMPORT_TEMPLATE_ROWS);
  questionsSheet["!cols"] = COLUMN_WIDTHS.map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(workbook, questionsSheet, "الأسئلة");

  const helpSheet = XLSX.utils.aoa_to_sheet(HELP_LINES);
  helpSheet["!cols"] = [{ wch: 100 }];
  XLSX.utils.book_append_sheet(workbook, helpSheet, "تعليمات");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const bytes = new Uint8Array(buffer);

  return new Response(bytes, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="ufuq-quiz-import-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
