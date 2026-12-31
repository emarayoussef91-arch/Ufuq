import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_POINTS,
  IMPORT_TEMPLATE_ROWS,
  MAX_IMPORT_QUESTIONS,
  MAX_POINTS,
  importFileExtension,
  normalizeType,
  parseImportRows,
  parseQuestionsFromText,
  resolveCorrectIndex,
  validateImportDraft,
  validateImportDrafts,
} from "../web/src/lib/utils/quiz-import.ts";

/* ------------------------------ صفوف Excel / القالب ------------------------------ */

test("قالب Excel: القراءة التلقائية لكل الأنواع", () => {
  const res = parseImportRows(IMPORT_TEMPLATE_ROWS);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 4);

  const [q1, q2, tf, essay] = res.drafts;
  assert.equal(q1.question_type, "mcq");
  assert.equal(q1.question_text, "ما هي عاصمة مصر؟");
  assert.deepEqual(q1.options, ["القاهرة", "الإسكندرية", "الجيزة", "أسوان"]);
  assert.equal(q1.correct_option, 0);
  assert.equal(q1.points, 2);

  assert.equal(q2.correct_option, 1);
  assert.equal(q2.points, 1);

  assert.equal(tf.question_type, "true_false");
  assert.deepEqual(tf.options, ["صح", "خطأ"]);
  assert.equal(tf.correct_option, 0);
  assert.equal(tf.points, 1);

  assert.equal(essay.question_type, "essay");
  assert.deepEqual(essay.options, []);
  assert.equal(essay.correct_option, 0);
  assert.equal(essay.points, 5);

  for (const d of res.drafts) {
    assert.equal(validateImportDraft(d).ok, true);
  }
});

test("Excel بهيدر بترتيب مختلف وأسماء بديلة", () => {
  const rows = [
    ["Question", "Option A", "Option B", "Option C", "Correct Answer", "Points", "Type"],
    ["What is 2 + 2?", "3", "4", "5", "B", "2.5", "MCQ"],
    ["The sun rises in the east", "", "", "", "TRUE", "", "True/False"],
    ["Explain photosynthesis", "", "", "", "", "10", "Essay"],
  ];
  const res = parseImportRows(rows);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 3);
  assert.equal(res.drafts[0].options.length, 3);
  assert.equal(res.drafts[0].correct_option, 1);
  assert.equal(res.drafts[0].points, 2.5);
  assert.equal(res.drafts[1].question_type, "true_false");
  assert.equal(res.drafts[1].correct_option, 0);
  assert.equal(res.drafts[2].question_type, "essay");
  assert.equal(res.drafts[2].points, 10);
});

test("Excel: الإجابة بنص الاختيار مش بالحرف", () => {
  const rows = [
    ["نوع السؤال", "نص السؤال", "اختيار أ", "اختيار ب", "اختيار ج", "الإجابة الصحيحة", "الدرجة"],
    ["اختيار من متعدد", "أكبر قارة في العالم؟", "أفريقيا", "آسيا", "أوروبا", "آسيا", "3"],
    ["صح/خطأ", "القاهرة عاصمة مصر", "", "", "", "خطأ", ""],
  ];
  const res = parseImportRows(rows);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.equal(res.drafts[0].correct_option, 1);
  assert.equal(res.drafts[0].points, 3);
  assert.equal(res.drafts[1].correct_option, 1);
  assert.equal(res.drafts[1].points, DEFAULT_POINTS.true_false);
});

test("Excel: بدون هيدر وبدون عمود النوع (7 أعمدة)", () => {
  const rows = [
    ["ما هي عاصمة مصر؟", "القاهرة", "الإسكندرية", "الجيزة", "أسوان", "أ", "2"],
    ["اشرح قانون نيوتن الأول", "", "", "", "", "", "7"],
  ];
  const res = parseImportRows(rows);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.equal(res.drafts[0].question_type, "mcq");
  assert.equal(res.drafts[0].correct_option, 0);
  assert.equal(res.drafts[0].points, 2);
  assert.equal(res.drafts[1].question_type, "essay");
  assert.equal(res.drafts[1].points, 7);
});

test("Excel: علامة * على الاختيار الصحيح من غير عمود إجابة", () => {
  const rows = [
    ["نوع السؤال", "نص السؤال", "اختيار أ", "اختيار ب", "اختيار ج"],
    ["اختيار من متعدد", "عاصمة مصر؟", "الإسكندرية", "*القاهرة", "أسوان"],
  ];
  const res = parseImportRows(rows);
  assert.equal(res.errors.length, 0);
  assert.equal(res.drafts.length, 1);
  assert.equal(res.drafts[0].correct_option, 1);
  assert.deepEqual(res.drafts[0].options, ["الإسكندرية", "القاهرة", "أسوان"]);
});

test("Excel: صفوف فاضية وأخطاء بتتسجل من غير ما توقف الباقي", () => {
  const rows = [
    ["نوع السؤال", "نص السؤال", "اختيار أ", "اختيار ب", "الإجابة الصحيحة"],
    ["", "", "", "", ""],
    ["اختيار من متعدد", "سؤال ناقص اختيار", "واحد", "", "أ"],
    ["مقالي", "", "", "", ""],
    ["اختيار من متعدد", "سؤال سليم", "صح", "غلط", "ب"],
  ];
  const res = parseImportRows(rows);
  assert.equal(res.drafts.length, 2); // الناقص اختيار + السليم (الناقص نصه اترفض)
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /صف 4/);

  const bad = res.drafts.find((d) => d.question_text === "سؤال ناقص اختيار");
  assert.ok(bad);
  const v = validateImportDraft(bad);
  assert.equal(v.ok, false);
  if (!v.ok) assert.match(v.error, /اختيارين/);

  const good = res.drafts.find((d) => d.question_text === "سؤال سليم");
  assert.ok(good);
  assert.equal(validateImportDraft(good).ok, true);
  assert.equal(good.correct_option, 1);
});

/* ------------------------------ لصق جدول (Tabs) و CSV ------------------------------ */

test("لصق من Excel (Tabs) بيتعرف عليه تلقائيًا", () => {
  const text = [
    "نوع السؤال\tنص السؤال\tاختيار أ\tاختيار ب\tالإجابة الصحيحة\tالدرجة",
    "اختيار من متعدد\tما هي عاصمة مصر؟\tالقاهرة\tالجيزة\tأ\t2",
    "صح/خطأ\tالماء يغلي عند 100 درجة\t\t\tصح\t1",
  ].join("\n");
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.equal(res.drafts[0].question_type, "mcq");
  assert.equal(res.drafts[0].correct_option, 0);
  assert.equal(res.drafts[1].question_type, "true_false");
  assert.equal(res.drafts[1].correct_option, 0);
});

test("CSV بفاصلة مع هيدر", () => {
  const text = [
    "نص السؤال,اختيار أ,اختيار ب,الإجابة الصحيحة,الدرجة",
    "ما هي عاصمة مصر؟,القاهرة,الجيزة,القاهرة,2",
    "كم عدد أيام الأسبوع؟,7,5,7,1",
  ].join("\n");
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.equal(res.drafts[0].correct_option, 0);
  assert.equal(res.drafts[0].points, 2);
  assert.equal(res.drafts[1].correct_option, 0);
});

/* ------------------------------ النص الحر (Word / PDF) ------------------------------ */

test("نص حر: أسئلة مرقمة + اختيارات + إجابة + درجة + صح/خطأ + مقالي", () => {
  const text = `
1) ما هي عاصمة مصر؟
أ) القاهرة
ب) الإسكندرية
ج) الجيزة
الإجابة: أ
الدرجة: 2

2) ناتج 7 × 8 = ؟
- 54
- 56 *
- 64
- 48

[صح/خطأ] الماء يغلي عند 100 درجة
الإجابة: صح

[مقالي] اشرح نظرية فيثاغورس (5 درجات)
`;
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 4);

  const [q1, q2, tf, essay] = res.drafts;
  assert.equal(q1.question_type, "mcq");
  assert.equal(q1.question_text, "ما هي عاصمة مصر؟");
  assert.deepEqual(q1.options, ["القاهرة", "الإسكندرية", "الجيزة"]);
  assert.equal(q1.correct_option, 0);
  assert.equal(q1.points, 2);

  assert.equal(q2.question_type, "mcq");
  assert.deepEqual(q2.options, ["54", "56", "64", "48"]);
  assert.equal(q2.correct_option, 1);
  assert.equal(q2.points, 1);

  assert.equal(tf.question_type, "true_false");
  assert.equal(tf.question_text, "الماء يغلي عند 100 درجة");
  assert.equal(tf.correct_option, 0);
  assert.equal(tf.points, 1);

  assert.equal(essay.question_type, "essay");
  assert.equal(essay.question_text, "اشرح نظرية فيثاغورس");
  assert.equal(essay.points, 5);

  for (const d of res.drafts) assert.equal(validateImportDraft(d).ok, true);
});

test("نص حر: اختيارات مرقمة 1) 2) 3) مع أسئلة مرقمة من غير سطور فاضية", () => {
  const text = `1. ما هي عاصمة مصر؟
1) القاهرة
2) الإسكندرية
3) الجيزة
الإجابة: 1
2. ما هي عاصمة فرنسا؟
1) باريس
2) لندن
3) روما
الإجابة: 1`;
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.deepEqual(res.drafts[0].options, ["القاهرة", "الإسكندرية", "الجيزة"]);
  assert.equal(res.drafts[0].correct_option, 0);
  assert.deepEqual(res.drafts[1].options, ["باريس", "لندن", "روما"]);
  assert.equal(res.drafts[1].correct_option, 0);
  assert.equal(res.drafts[1].question_text, "ما هي عاصمة فرنسا؟");
});

test("نص حر: سؤال بادئ بـ س: + إجابة نصية + علامة ✓", () => {
  const text = `س: أكبر قارة في العالم؟
أ) أفريقيا
ب) آسيا ✓
ج) أوروبا
الإجابة الصحيحة: ب

س2: الجمعة بعد الخميس
أ) صح
ب) خطأ
الإجابة: صح`;
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 2);
  assert.equal(res.drafts[0].correct_option, 1);
  assert.equal(res.drafts[0].question_text, "أكبر قارة في العالم؟");
  assert.equal(res.drafts[1].question_type, "true_false");
  assert.equal(res.drafts[1].correct_option, 0);
});

test("نص حر: أسئلة بدون ترقيم مفصولة بسطر فاضي + سطر نوع", () => {
  const text = `نوع السؤال: مقالي
اشرح الفرق بين الحتمية والاحتمالية في البحث العلمي (3 درجات)

ما هي وحدة قياس القوة؟
أ) الجول
ب) النيوتن
ج) الواط
الإجابة: النيوتن

ضع صح أو خطأ: الشمس كوكب
الإجابة: خطأ`;
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 3);
  assert.equal(res.drafts[0].question_type, "essay");
  assert.equal(res.drafts[0].points, 3);
  assert.equal(res.drafts[0].question_text, "اشرح الفرق بين الحتمية والاحتمالية في البحث العلمي");
  assert.equal(res.drafts[1].question_type, "mcq");
  assert.equal(res.drafts[1].correct_option, 1); // بالإجابة النصية
  // السؤال الأخير نوعه مش متحدد → صح/خطأ لأن الإجابة صح/خطأ ومفيش اختيارات
  assert.equal(res.drafts[2].question_type, "true_false");
  assert.equal(res.drafts[2].correct_option, 1);
});

test("نص حر: خيارات متعددة الأسطر وتحديد الإجابة بعلامة * في أول الخيار", () => {
  const text = `اختر الإجابة الصحيحة: أي من العبارات التالية صحيحة عن الخلية؟
أ) الخلية هي وحدة بناء الكائن الحي
*ب) جميع الخلايا تحتوي على نواة
ج) الخلايا النباتية فقط لها جدار خلوي
الدرجة: 3`;
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 1);
  assert.equal(res.drafts[0].correct_option, 1);
  assert.equal(res.drafts[0].points, 3);
  assert.equal(res.drafts[0].question_text, "اختر الإجابة الصحيحة: أي من العبارات التالية صحيحة عن الخلية؟");
});

test("نص حر: أسئلة فيها مشاكل بتظهر في التقييم من غير ما تمنع الباقي", () => {
  const text = `1) سؤال بدون إجابة
أ) واحد
ب) اثنين

[صح/خطأ] الشمس تشرق من الغرب

2) سؤال سليم
أ) صح
ب) غلط
الإجابة: ب`;
  const res = parseQuestionsFromText(text);
  assert.equal(res.drafts.length, 3);
  const results = res.drafts.map((d) => validateImportDraft(d));
  assert.equal(results[0].ok, false);
  assert.equal(results[1].ok, false);
  assert.equal(results[2].ok, true);
  if (results[2].ok) assert.equal(results[2].value.correct_option, 1);
});

test("نص حر: سؤال باختيار واحد بس بيرجع خطأ تحقق", () => {
  const res = parseQuestionsFromText(
    `1) سؤال اختيار واحد بس
أ) واحد
الإجابة: أ`,
  );
  assert.equal(res.drafts.length, 1);
  const v = validateImportDraft(res.drafts[0]);
  assert.equal(v.ok, false);
  if (!v.ok) assert.match(v.error, /اختيارين/);
});

test("نص حر بسطر فاضي بين كل سطر (زي Word): مش بيقسم السؤال غلط", () => {
  const text = [
    "1) What is the capital of Egypt?",
    "",
    "A) Cairo",
    "",
    "B) Alexandria",
    "",
    "C) Giza",
    "",
    "Answer: A",
    "",
    "Points: 2",
    "",
    "2) Water boils at 100 degrees Celsius",
    "",
    "Answer: True",
    "",
    "3) Explain photosynthesis",
    "",
    "Points: 5",
    "",
  ].join("\n");
  const res = parseQuestionsFromText(text);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 3);

  assert.equal(res.drafts[0].question_type, "mcq");
  assert.equal(res.drafts[0].question_text, "What is the capital of Egypt?");
  assert.equal(res.drafts[0].options.length, 3);
  assert.equal(res.drafts[0].correct_option, 0);
  assert.equal(res.drafts[0].points, 2);

  assert.equal(res.drafts[1].question_type, "true_false");
  assert.equal(res.drafts[1].question_text, "Water boils at 100 degrees Celsius");
  assert.equal(res.drafts[1].correct_option, 0);
  assert.equal(res.drafts[1].points, 1);

  assert.equal(res.drafts[2].question_type, "essay");
  assert.equal(res.drafts[2].question_text, "Explain photosynthesis");
  assert.equal(res.drafts[2].points, 5);

  for (const d of res.drafts) assert.equal(validateImportDraft(d).ok, true);
});

test("validateImportDraft: بيرفض بيانات مش كائن/فاضية بأمان", () => {
  assert.equal(validateImportDraft(null).ok, false);
  assert.equal(validateImportDraft(undefined).ok, false);
  assert.equal(validateImportDraft("سؤال").ok, false);
});

test("نص فاضي يرجع نتيجة فاضية", () => {
  const res = parseQuestionsFromText("   \n\n  ");
  assert.deepEqual(res.drafts, []);
  assert.deepEqual(res.errors, []);
  const rows = parseImportRows([]);
  assert.deepEqual(rows.drafts, []);
});

test("حد أقصى لعدد الأسئلة في الملف الواحد", () => {
  const rows = [["نص السؤال", "اختيار أ", "اختيار ب", "الإجابة الصحيحة"]];
  for (let i = 0; i < MAX_IMPORT_QUESTIONS + 15; i++) {
    rows.push([`سؤال رقم ${i + 1}`, "أ", "ب", "أ"]);
  }
  const res = parseImportRows(rows);
  assert.equal(res.drafts.length, MAX_IMPORT_QUESTIONS);
  assert.equal(res.errors.length, 1);
  assert.match(res.errors[0], /300/);
});

/* ------------------------------ التحقق (validateImportDraft) ------------------------------ */

test("validateImportDraft: تنظيف المسافات والاختيارات الفاضية في الآخر", () => {
  const v = validateImportDraft({
    question_type: "mcq",
    question_text: "  ما هي عاصمة مصر؟  ",
    options: ["القاهرة", "الجيزة", "", ""],
    correct_option: 0,
    points: 0.333,
  });
  assert.equal(v.ok, true);
  if (v.ok) {
    assert.equal(v.value.question_text, "ما هي عاصمة مصر؟");
    assert.deepEqual(v.value.options, ["القاهرة", "الجيزة"]);
    assert.equal(v.value.points, 0.33);
  }
});

test("validateImportDraft: أخطاء الاختيارات والدرجات والإجابات", () => {
  const base = {
    question_type: "mcq",
    question_text: "سؤال",
    options: ["أ", "ب"],
    correct_option: 0,
    points: 1,
  };
  assert.equal(validateImportDraft({ ...base, question_text: "  " }).ok, false);
  assert.equal(validateImportDraft({ ...base, options: ["أ"] }).ok, false);
  assert.equal(validateImportDraft({ ...base, options: ["أ", "ب", "", "د"] }).ok, false);
  assert.equal(validateImportDraft({ ...base, options: ["أ", "ب", "ج", "د", "هـ"] }).ok, false);
  assert.equal(validateImportDraft({ ...base, correct_option: 2 }).ok, false);
  assert.equal(validateImportDraft({ ...base, correct_option: -1 }).ok, false);
  assert.equal(validateImportDraft({ ...base, points: 0 }).ok, false);
  assert.equal(validateImportDraft({ ...base, points: Number.NaN }).ok, false);
  assert.equal(validateImportDraft({ ...base, points: MAX_POINTS + 1 }).ok, false);
  assert.equal(validateImportDraft({ ...base, points: MAX_POINTS }).ok, true);
  assert.equal(validateImportDraft({ ...base, question_text: "س".repeat(2001) }).ok, false);

  // صح/خطأ: الاختيارات بتتفرض صح/خطأ والإجابة لازم 0 أو 1
  const tf = validateImportDraft({
    question_type: "true_false",
    question_text: "عبارة",
    options: ["أي كلام"],
    correct_option: 1,
    points: 1,
  });
  assert.equal(tf.ok, true);
  if (tf.ok) assert.deepEqual(tf.value.options, ["صح", "خطأ"]);
  assert.equal(
    validateImportDraft({
      question_type: "true_false",
      question_text: "عبارة",
      options: [],
      correct_option: -1,
      points: 1,
    }).ok,
    false,
  );

  // مقالي: بيتحول دايمًا لاختيارات فاضية وإجابة 0
  const essay = validateImportDraft({
    question_type: "essay",
    question_text: "اشرح",
    options: ["أ", "ب"],
    correct_option: 3,
    points: 5,
  });
  assert.equal(essay.ok, true);
  if (essay.ok) {
    assert.deepEqual(essay.value.options, []);
    assert.equal(essay.value.correct_option, 0);
  }
});

test("validateImportDrafts: بيرجع القيم الصالحة والأخطاء بأرقامها", () => {
  const res = validateImportDrafts([
    {
      question_type: "mcq",
      question_text: "سؤال سليم",
      options: ["أ", "ب"],
      correct_option: 0,
      points: 1,
    },
    {
      question_type: "mcq",
      question_text: "سؤال غلط",
      options: ["أ"],
      correct_option: 0,
      points: 1,
    },
  ]);
  assert.equal(res.values.length, 1);
  assert.equal(res.errors.length, 1);
  assert.equal(res.errors[0].index, 1);
});

/* ------------------------------ دوال مساعدة ------------------------------ */

test("resolveCorrectIndex: حروف وأرقام ونصوص", () => {
  const opts = ["القاهرة", "الإسكندرية", "الجيزة", "أسوان"];
  assert.equal(resolveCorrectIndex("أ", opts, "mcq"), 0);
  assert.equal(resolveCorrectIndex("أ)", opts, "mcq"), 0);
  assert.equal(resolveCorrectIndex("أ) القاهرة", opts, "mcq"), 0);
  assert.equal(resolveCorrectIndex("ب", opts, "mcq"), 1);
  assert.equal(resolveCorrectIndex("B", opts, "mcq"), 1);
  assert.equal(resolveCorrectIndex("2", opts, "mcq"), 1);
  assert.equal(resolveCorrectIndex("ج) الجيزة", opts, "mcq"), 2);
  assert.equal(resolveCorrectIndex("الجيزة", opts, "mcq"), 2);
  assert.equal(resolveCorrectIndex("الإجابة هي أسوان", opts, "mcq"), 3);
  assert.equal(resolveCorrectIndex("هـ", opts, "mcq"), 4);
  assert.equal(resolveCorrectIndex("لا يوجد", opts, "mcq"), -1);

  assert.equal(resolveCorrectIndex("صح", ["صح", "خطأ"], "true_false"), 0);
  assert.equal(resolveCorrectIndex("صحيحة", ["صح", "خطأ"], "true_false"), 0);
  assert.equal(resolveCorrectIndex("خطأ", ["صح", "خطأ"], "true_false"), 1);
  assert.equal(resolveCorrectIndex("false", ["صح", "خطأ"], "true_false"), 1);
  assert.equal(resolveCorrectIndex("✗", ["صح", "خطأ"], "true_false"), 1);
  assert.equal(resolveCorrectIndex("", ["صح", "خطأ"], "true_false"), -1);
});

test("importFileExtension: الأنواع المدعومة ورفض غيرها", () => {
  assert.equal(importFileExtension("questions.docx"), "docx");
  assert.equal(importFileExtension("QUESTIONS.XLSX"), "xlsx");
  assert.equal(importFileExtension("bank.xls"), "xls");
  assert.equal(importFileExtension("bank.csv"), "csv");
  assert.equal(importFileExtension("exam.pdf"), "pdf");
  assert.equal(importFileExtension("notes.txt"), "txt");
  assert.equal(importFileExtension("lesson.doc"), null);
  assert.equal(importFileExtension("archive.zip"), null);
  assert.equal(importFileExtension("images.png"), null);
  assert.equal(importFileExtension("noext"), null);
  assert.equal(importFileExtension(""), null);
});

test("normalizeType: عربي وإنجليزي", () => {
  assert.equal(normalizeType("اختيار من متعدد"), "mcq");
  assert.equal(normalizeType("MCQ"), "mcq");
  assert.equal(normalizeType("صح/خطأ"), "true_false");
  assert.equal(normalizeType("صح أو خطأ"), "true_false");
  assert.equal(normalizeType("True/False"), "true_false");
  assert.equal(normalizeType("مقالي"), "essay");
  assert.equal(normalizeType("Essay"), "essay");
  assert.equal(normalizeType("سؤال مقالي"), "essay");
  assert.equal(normalizeType("حاجه تانيه"), null);
  assert.equal(normalizeType(""), null);
});

test("xlsx round-trip: توليد قالب Excel وإعادة قراءته بنفس مسار الاستيراد", async () => {
  // Dependencies are installed under web/ (the Next.js app), while tests live at the repo root.
  const XLSX = await import("../web/node_modules/xlsx/xlsx.mjs");
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(IMPORT_TEMPLATE_ROWS);
  XLSX.utils.book_append_sheet(workbook, sheet, "الأسئلة");

  // Same write/read options used in template/route.ts and teacher/actions.ts
  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

  const parsedWb = XLSX.read(arrayBuffer, { type: "array" });
  const firstSheet = parsedWb.Sheets[parsedWb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(firstSheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  const res = parseImportRows(rows);
  assert.deepEqual(res.errors, []);
  assert.equal(res.drafts.length, 4);
  assert.equal(res.drafts[0].question_type, "mcq");
  assert.equal(res.drafts[0].correct_option, 0);
  assert.equal(res.drafts[0].points, 2);
  assert.equal(res.drafts[1].correct_option, 1);
  assert.equal(res.drafts[2].question_type, "true_false");
  assert.equal(res.drafts[3].question_type, "essay");

  // CSV path used in teacher/actions.ts
  const csv = XLSX.utils.sheet_to_csv(sheet);
  const csvWb = XLSX.read(csv, { type: "string" });
  const csvRows = XLSX.utils.sheet_to_json(csvWb.Sheets[csvWb.SheetNames[0]], {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  const csvRes = parseImportRows(csvRows);
  assert.deepEqual(csvRes.errors, []);
  assert.equal(csvRes.drafts.length, 4);
});
