/**
 * استيراد أسئلة الامتحان بالجملة — قراءة من Word / Excel / PDF أو نص ملصوق.
 * الملف ده نقي (بدون Next أو Supabase) عشان يشتغل في المتصفح والسيرفر ويتختبر بسهولة.
 *
 * الصيغ المدعومة:
 *  1) جدول (Excel / CSV / لصق من Excel):
 *     الأعمدة: نوع السؤال | نص السؤال | اختيار أ | اختيار ب | اختيار ج | اختيار د | الإجابة الصحيحة | الدرجة
 *     (أو مع هيدر بأسماء الأعمدة وترتيب مختلف — بيتم التعرف عليه تلقائيًا)
 *  2) نص حر (Word / PDF / لصق):
 *     كل سؤال يبدأ بسطر جديد (ممكن يكون مرقّم 1. / س1:) والأسئلة ممكن يفصل بينها سطر فاضي.
 *     الاختيارات: أ) ب) ج) د) أو a) b) c) d) أو - / •، والصح يتعلّم بـ * أو ✓ قبل أو بعد الاختيار.
 *     الإجابة: سطر «الإجابة: أ» / «الإجابة الصحيحة: القاهرة» / «الجواب: صح».
 *     الدرجة: سطر «الدرجة: 2» أو في آخر السؤال (2 درجة).
 *     النوع: [مقالي] أو [صح/خطأ] أو «نوع السؤال: مقالي» أو يتحدد تلقائيًا من وجود الاختيارات.
 */

export type ImportQuestionType = "mcq" | "true_false" | "essay";

export type ImportDraft = {
  question_type: ImportQuestionType;
  question_text: string;
  options: string[];
  /** فهرس الإجابة الصحيحة (0-based) — -1 يعني لسه مش محددة */
  correct_option: number;
  points: number;
  /** رقم الصف/السطر الأصلي في الملف للعرض */
  source?: string;
};

export type ImportQuestion = {
  question_type: ImportQuestionType;
  question_text: string;
  options: string[];
  correct_option: number;
  points: number;
};

export type ImportParseResult = {
  drafts: ImportDraft[];
  errors: string[];
};

export type ImportValidation = { ok: true; value: ImportQuestion } | { ok: false; error: string };

export type ImportQuestionsResult = { ok: true; inserted: number } | { ok: false; error: string };

export type ImportFileParseResult =
  | { ok: true; drafts: ImportDraft[]; errors: string[]; fileName: string; fileKind: string }
  | { ok: false; error: string };

const IMPORT_FILE_EXTENSIONS = ["xlsx", "xls", "csv", "docx", "pdf", "txt"] as const;
export type ImportFileExtension = (typeof IMPORT_FILE_EXTENSIONS)[number];

export function importFileExtension(fileName: string): ImportFileExtension | null {
  const ext =
    String(fileName ?? "")
      .trim()
      .toLowerCase()
      .split(".")
      .pop() ?? "";
  return (IMPORT_FILE_EXTENSIONS as readonly string[]).includes(ext)
    ? (ext as ImportFileExtension)
    : null;
}

export const MAX_IMPORT_QUESTIONS = 300;
export const MAX_IMPORT_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_QUESTION_TEXT_LENGTH = 2000;
export const MAX_OPTION_LENGTH = 500;
export const MAX_POINTS = 100;

export const DEFAULT_POINTS: Record<ImportQuestionType, number> = {
  mcq: 1,
  true_false: 1,
  essay: 5,
};

export const IMPORT_TEMPLATE_ROWS: string[][] = [
  [
    "نوع السؤال",
    "نص السؤال",
    "اختيار أ",
    "اختيار ب",
    "اختيار ج",
    "اختيار د",
    "الإجابة الصحيحة",
    "الدرجة",
  ],
  ["اختيار من متعدد", "ما هي عاصمة مصر؟", "القاهرة", "الإسكندرية", "الجيزة", "أسوان", "أ", "2"],
  ["اختيار من متعدد", "ناتج 7 × 8 يساوي:", "54", "56", "64", "48", "ب", "1"],
  ["صح/خطأ", "الماء يغلي عند 100 درجة مئوية", "", "", "", "", "صح", "1"],
  ["مقالي", "اشرح نظرية فيثاغورس مع ذكر مثال", "", "", "", "", "", "5"],
];

/* ------------------------------ تطبيع النصوص ------------------------------ */

function toEnglishDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

function stripBidi(input: string): string {
  return input.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
}

export function normalizeArabic(input: string): string {
  return stripBidi(String(input ?? ""))
    .replace(/[\u064b-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\u00a0/g, " ");
}

function normKey(input: string): string {
  return normalizeArabic(input)
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function cleanCell(value: unknown): string {
  return stripBidi(toEnglishDigits(String(value ?? "")))
    .replace(/\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function parseNumber(raw: string): number {
  const s = toEnglishDigits(String(raw ?? ""))
    .replace(/[٫,]/g, ".")
    .replace(/[^\d.\-]/g, "");
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/* ------------------------------ أنواع الأسئلة ------------------------------ */

const TYPE_ALIASES: Array<[ImportQuestionType, string[]]> = [
  [
    "mcq",
    [
      "اختيار من متعدد",
      "اختيار من متعدد (mcq)",
      "اختيار من متعدد - mcq",
      "اختيار من متعدد mcq",
      "اختياري",
      "اختيار",
      "موضوعي",
      "mcq",
      "multiple choice",
      "choice",
    ],
  ],
  [
    "true_false",
    [
      "صح او خطا",
      "صح وخطا",
      "صح/خطا",
      "صح / خطا",
      "صح-خطا",
      "صح خطا",
      "صح او خطا (true/false)",
      "صح وخطأ",
      "صح/خطأ",
      "صح أو خطأ",
      "صح و خطأ",
      "صح و خطا",
      "true/false",
      "true / false",
      "true_false",
      "true false",
      "truefalse",
      "tf",
      "t/f",
    ],
  ],
  [
    "essay",
    [
      "مقالي",
      "مقالى",
      "مقال",
      "مقالة",
      "مقاله",
      "مقالي قصير",
      "سؤال مقالي",
      "سؤال مقالى",
      "كتابي",
      "essay",
      "written",
      "short answer",
    ],
  ],
];

const TYPE_MAP: Map<string, ImportQuestionType> = new Map();
for (const [type, aliases] of TYPE_ALIASES) {
  for (const alias of aliases) TYPE_MAP.set(normKey(alias), type);
}

export function normalizeType(raw: string): ImportQuestionType | null {
  let n = normKey(raw);
  if (!n) return null;
  n = n.replace(/^[\s[\]()【】*\-–—:：]+|[\s[\]()【】*\-–—:：]+$/g, "").trim();
  if (!n) return null;
  const direct = TYPE_MAP.get(n);
  if (direct) return direct;
  if (n.startsWith("سؤال ")) {
    const inner = TYPE_MAP.get(n.slice("سؤال ".length).trim());
    if (inner) return inner;
  }
  if (n.includes("صح") && n.includes("خطا")) return "true_false";
  if (n.includes("اختيار") && n.includes("متعدد")) return "mcq";
  return null;
}

const ANSWER_LINE_RE =
  /^\s*(?:ال[إأا]جابة(?:\s*الصحيحة)?|الجواب(?:\s*الصحيح)?|answer|correct(?:\s*answer)?)\s*(?:هي|هو)?\s*[:：\-=]\s*(.*)$/i;

const POINTS_LINE_RE =
  /^\s*(?:الدرجة|الدرجه|درجة(?:\s*السؤال)?|النقاط|points?|score)\s*[:：\-=]?\s*([0-9]+(?:\.[0-9]+)?)\s*(?:درجة|درجات|نقطة|نقاط)?\s*$/i;

const Q_EXPLICIT_RE = /^\s*(?:س|سؤال|question|q)\s*(\d*)\s*[.:：\-–)]\s*(.*)$/i;
const Q_NUMBER_RE = /^\s*(\d{1,3})\s*[.)：:]\s+(.*)$/;
const Q_NUMBER_DASH_RE = /^\s*(\d{1,3})\s*-\s+(.*)$/;

const INLINE_POINTS_RE = /[([{]\s*([0-9]+(?:\.[0-9]+)?)\s*(?:درجة|درجات|نقطة|نقاط)\s*[)\]}]?\s*$/;

/* ------------------------------ تحليل الاختيارات والإجابات ------------------------------ */

function letterToIndex(token: string): number | null {
  const t = normKey(token).replace(/[()[\]\.\-:：]/g, "");
  if (/^[1-4]$/.test(t)) return Number(t) - 1;
  if (t === "ا" || t === "a") return 0;
  if (t === "ب" || t === "b") return 1;
  if (t === "ج" || t === "c") return 2;
  if (t === "د" || t === "d") return 3;
  if (t === "ه" || t === "هـ" || t === "e") return 4;
  return null;
}

export function resolveCorrectIndex(
  raw: string,
  options: string[],
  type: ImportQuestionType,
): number {
  const n = normKey(raw);
  if (!n) return -1;

  if (type === "true_false") {
    if (/خطا|غلط|false|^f$|^x$|✗|✘|^لا$/.test(n)) return 1;
    if (/صح|صحيح|true|^t$|✓|✔|^نعم$/.test(n)) return 0;
    if (n === "1") return 0;
    if (n === "2" || n === "0") return 1;
    return -1;
  }

  if (type === "essay") return 0;

  const normOpts = options.map((o) => normKey(o));

  // 1) تطابق مع نص اختيار
  const exact = normOpts.indexOf(n);
  if (exact >= 0) return exact;

  // 2) حرف أو رقم مباشر (أ / ب / ج / د / a / b / c / d / 1..4)
  const direct = letterToIndex(n);
  if (direct !== null) return direct;

  // 3) "أ) القاهرة" أو "1- القاهرة" أو "a. Cairo"
  const m = n.match(/^\(?([ابجدهـa-e1-4])\)?\s*[.)\-:：]\s*(.*)$/);
  if (m) {
    const idx = letterToIndex(m[1]);
    if (idx !== null) {
      const rest = m[2].trim();
      if (!rest) return idx;
      const byText = normOpts.indexOf(rest);
      if (byText >= 0) return byText;
      return idx;
    }
  }

  // 4) الإجابة نص طويل فيه الاختيار: "الإجابة هي القاهرة"
  const byContains = normOpts.findIndex((o) => o.length >= 2 && (n.includes(o) || o.includes(n)));
  if (byContains >= 0) return byContains;

  return -1;
}

type ParsedOption = { text: string; marked: boolean };

function makeOption(raw: string, marked: boolean): ParsedOption {
  let text = cleanCell(raw).replace(/\s+/g, " ");
  let isCorrect = marked;

  const lead = text.match(/^(?:[*✓✔✅]|\(صح\))\s*(.+)$/);
  if (lead) {
    text = lead[1].trim();
    isCorrect = true;
  }
  const trail = text.match(
    /^(.+?)\s*(?:[*✓✔✅]|\((?:الإجابة الصحيحة|الاجابة الصحيحة|صح|correct|answer)\))\s*$/i,
  );
  if (trail) {
    text = trail[1].trim();
    isCorrect = true;
  }
  return { text, marked: isCorrect };
}

function parseOptionLine(line: string): ParsedOption | null {
  // * خيار صحيح
  let m = line.match(/^\s*[*✓✔✅•]\s*(.+)$/);
  if (m) return makeOption(m[1], m[0].trim().startsWith("•") ? false : true);

  // أ) ... | (أ) ... | a. ... | 1) ... | 1- ...
  m = line.match(
    /^\s*(?:\(\s*([أ-يa-zA-Z]{1}|هـ|\d{1,2})\s*\)|\[\s*([أ-يa-zA-Z]{1}|هـ|\d{1,2})\s*\]|([أ-يa-zA-Z]{1}|هـ|\d{1,2})\s*[).\-:：])\s*(.+)$/,
  );
  if (m) {
    const label = m[1] ?? m[2] ?? m[3] ?? "";
    // نتجنب ما نعتبر سطر زي "س: ..." أو "سؤال ..." خيار
    if (!/^(?:س|سؤال|question|q|الإجابة|الجواب|answer)$/i.test(label)) {
      return makeOption(m[4], false);
    }
  }

  // - نص | • نص (نقطة/شرطة)
  m = line.match(/^\s*[-–—•·]\s+(.+)$/);
  if (m) return makeOption(m[1], false);

  return null;
}

/* ------------------------------ استخراج بادئة النوع ------------------------------ */

function extractTypePrefix(line: string): { type: ImportQuestionType; rest: string } | null {
  // "نوع السؤال: مقالي" (سطر نوع لوحده)
  const typeLine = line.match(/^\s*(?:نوع(?:\s*السؤال)?|النوع)\s*[:：\-]\s*(.+)$/i);
  if (typeLine) {
    const t = normalizeType(typeLine[1]);
    if (t) return { type: t, rest: "" };
  }

  // "[مقالي] النص..." أو "(صح/خطأ) النص..."
  const bracket = line.match(/^\s*[[(【]\s*([^[\]()【】]{1,40})\s*[\])】]\s*(.*)$/);
  if (bracket) {
    const t = normalizeType(bracket[1]);
    if (t) return { type: t, rest: bracket[2].trim() };
  }

  // "مقالي: النص..." أو "صح/خطأ: النص..." أو "سؤال مقالي: ..."
  const prefix = line.match(/^\s*([^:：]{2,30}?)\s*[:：]\s*(.+)$/);
  if (prefix) {
    const t = normalizeType(prefix[1]);
    if (t) return { type: t, rest: prefix[2].trim() };
  }

  return null;
}

/* ------------------------------ تحليل الصفوف (Excel / CSV) ------------------------------ */

type ColumnMap = {
  type: number;
  question: number;
  options: number[];
  answer: number;
  points: number;
};

const HEADER_QUESTION = new Set(
  [
    "السؤال",
    "نص السؤال",
    "نص السؤال *",
    "question",
    "question text",
    "question_text",
    "text",
    "نص",
  ].map(normKey),
);
const HEADER_TYPE = new Set(
  ["نوع السؤال", "النوع", "نوع", "type", "question type", "question_type", "questiontype"].map(
    normKey,
  ),
);
const HEADER_ANSWER = new Set(
  [
    "الإجابة الصحيحة",
    "الاجابة الصحيحة",
    "الإجابة",
    "الاجابة",
    "الجواب",
    "الجواب الصحيح",
    "correct answer",
    "answer",
    "correct",
    "correct option",
    "correct_option",
  ].map(normKey),
);
const HEADER_POINTS = new Set(
  ["الدرجة", "درجة", "درجة السؤال", "النقاط", "points", "point", "score", "mark", "marks"].map(
    normKey,
  ),
);

function normalizeHeaderCell(cell: string): string {
  return normKey(cell)
    .replace(/[*:：]/g, "")
    .trim();
}

function detectHeaderMap(cells: string[]): ColumnMap | null {
  const keys = cells.map(normalizeHeaderCell);
  const find = (set: Set<string>) => keys.findIndex((k) => set.has(k));
  const qIdx = find(HEADER_QUESTION);
  const aIdx = find(HEADER_ANSWER);
  const tIdx = find(HEADER_TYPE);

  // لازم يبقى فيه عمود سؤال واضح أو عمود إجابة واضح عشان نعتبره هيدر
  if (qIdx < 0 && aIdx < 0) return null;

  const pIdx = find(HEADER_POINTS);
  const optIndices = keys
    .map((k, i) => (/^(?:اختيار|الاختيار|option|choice)/.test(k) ? i : -1))
    .filter((i) => i >= 0);

  if (optIndices.length === 0 && qIdx >= 0) {
    const endCandidates = [aIdx, pIdx].filter((i) => i > qIdx).sort((a, b) => a - b);
    const end = endCandidates[0] ?? keys.length;
    for (let i = qIdx + 1; i < end && optIndices.length < 4; i++) optIndices.push(i);
  }

  return {
    type: tIdx,
    question: qIdx,
    options: optIndices.slice(0, 4),
    answer: aIdx,
    points: pIdx,
  };
}

function stripQuestionPrefix(line: string): string {
  const m = line.match(/^\s*(?:س|سؤال|question|q)\s*\d*\s*[.:：\-–)]\s*/i);
  if (m) return line.slice(m[0].length).trim();
  const n = line.match(/^\s*\d{1,3}\s*[.)：:]\s+/);
  if (n) return line.slice(n[0].length).trim();
  const h = line.match(/^\s*\d{1,3}\s*-\s+/);
  if (h) return line.slice(h[0].length).trim();
  return line.trim();
}

function inferType(options: string[], answerRaw: string): ImportQuestionType {
  const tfAnswer = resolveCorrectIndex(answerRaw, ["صح", "خطأ"], "true_false");
  if (options.length >= 2) {
    const normOpts = options.map(normKey);
    const isTfOpts =
      options.length === 2 &&
      ((normOpts[0] === "صح" && normOpts[1] === "خطا") ||
        (normOpts[0] === "صحيح" && normOpts[1] === "خطا") ||
        (normOpts[0] === "true" && normOpts[1] === "false"));
    return isTfOpts ? "true_false" : "mcq";
  }
  if (options.length === 0) {
    return answerRaw.trim() !== "" && tfAnswer >= 0 ? "true_false" : "essay";
  }
  return "mcq";
}

function makeDraft(
  question_type: ImportQuestionType,
  question_text: string,
  options: string[],
  correct_option: number,
  points: number,
  source: string,
): ImportDraft {
  return {
    question_type,
    question_text,
    options:
      question_type === "true_false" ? ["صح", "خطأ"] : question_type === "essay" ? [] : options,
    correct_option: question_type === "essay" ? 0 : correct_option,
    points,
    source,
  };
}

function parseTableRow(
  cells: string[],
  map: ColumnMap | null,
  rowNo: number,
): { draft?: ImportDraft; error?: string } {
  const source = `صف ${rowNo}`;
  const clean = cells.map(cleanCell);
  if (clean.every((c) => !c)) return {};

  let rawType = "";
  let questionRaw = "";
  let rawOptions: string[] = [];
  let answerRaw = "";
  let pointsRaw = "";

  if (map) {
    const get = (i: number) => (i >= 0 && i < clean.length ? clean[i] : "");
    rawType = get(map.type);
    questionRaw = get(map.question);
    rawOptions = map.options.map(get);
    answerRaw = get(map.answer);
    pointsRaw = get(map.points);
  } else {
    const firstType = normalizeType(clean[0] ?? "");
    if (firstType) {
      // ترتيب القالب: نوع، سؤال، أ، ب، ج، د، إجابة، درجة
      rawType = clean[0] ?? "";
      questionRaw = clean[1] ?? "";
      rawOptions = [clean[2] ?? "", clean[3] ?? "", clean[4] ?? "", clean[5] ?? ""];
      answerRaw = clean[6] ?? "";
      pointsRaw = clean[7] ?? "";
    } else {
      // نفس الترتيب من غير عمود النوع (7 أعمدة) أو سؤال مقالي لوحده
      questionRaw = clean[0] ?? "";
      rawOptions = [clean[1] ?? "", clean[2] ?? "", clean[3] ?? "", clean[4] ?? ""];
      answerRaw = clean[5] ?? "";
      pointsRaw = clean[6] ?? "";
    }
  }

  questionRaw = stripQuestionPrefix(cleanCell(questionRaw));
  let tagType: ImportQuestionType | null = null;
  const leadingTag = extractTypePrefix(questionRaw);
  if (leadingTag) {
    tagType = leadingTag.type;
    questionRaw = leadingTag.rest;
  }
  if (!questionRaw) return { error: `${source}: نص السؤال فاضي` };

  const parsedOptions = rawOptions
    .map((o) => cleanCell(o))
    .filter((o) => Boolean(o))
    .map((o) => makeOption(o, false));
  const optTexts = parsedOptions.map((o) => o.text);
  const markedIdx = parsedOptions.findIndex((o) => o.marked);

  let type: ImportQuestionType | null = normalizeType(rawType) ?? tagType;
  const tfAnswer = resolveCorrectIndex(answerRaw, ["صح", "خطأ"], "true_false");
  if (!type) type = inferType(optTexts, answerRaw);

  const points = pointsRaw !== "" ? parseNumber(pointsRaw) : DEFAULT_POINTS[type];

  if (type === "true_false") {
    let correct = tfAnswer;
    if (correct < 0 && markedIdx >= 0) {
      correct = resolveCorrectIndex(optTexts[markedIdx] ?? "", ["صح", "خطأ"], "true_false");
    }
    return { draft: makeDraft(type, questionRaw, [], correct, points, source) };
  }
  if (type === "essay") {
    return { draft: makeDraft(type, questionRaw, [], 0, points, source) };
  }

  const ansIdx = resolveCorrectIndex(answerRaw, optTexts, "mcq");
  const correct = ansIdx >= 0 ? ansIdx : markedIdx;
  return { draft: makeDraft("mcq", questionRaw, optTexts, correct, points, source) };
}

function finalizeResult(drafts: ImportDraft[], errors: string[]): ImportParseResult {
  let list = drafts;
  let errs = errors;
  if (list.length > MAX_IMPORT_QUESTIONS) {
    errs = [
      ...errs,
      `الملف فيه ${list.length} سؤال — هيتعرض أول ${MAX_IMPORT_QUESTIONS} بس. قسّمه على أكتر من مرة.`,
    ];
    list = list.slice(0, MAX_IMPORT_QUESTIONS);
  }
  return { drafts: list, errors: errs };
}

export function parseImportRows(rows: unknown[][]): ImportParseResult {
  const table = (Array.isArray(rows) ? rows : []).map((r) =>
    (Array.isArray(r) ? r : [r]).map((c) => cleanCell(c)),
  );

  let start = 0;
  while (start < table.length && table[start].every((c) => !c)) start += 1;
  const drafts: ImportDraft[] = [];
  const errors: string[] = [];
  if (start >= table.length) return { drafts, errors };

  const map = detectHeaderMap(table[start]);
  const firstDataRow = map ? start + 1 : start;

  for (let i = firstDataRow; i < table.length; i++) {
    const row = table[i];
    if (row.every((c) => !c)) continue;
    const res = parseTableRow(row, map, i + 1);
    if (res.draft) drafts.push(res.draft);
    if (res.error) errors.push(res.error);
  }

  return finalizeResult(drafts, errors);
}

/* ------------------------------ تحليل النص الحر (Word / PDF / لصق) ------------------------------ */

type Block = {
  lineNo: number;
  questionLines: string[];
  options: ParsedOption[];
  answerRaw: string;
  pointsRaw: string;
  explicitType: ImportQuestionType | null;
};

type QuestionStart = {
  rest: string;
  kind: "explicit" | "number";
  number: number | null;
};

function matchQuestionStart(line: string): QuestionStart | null {
  const explicit = line.match(Q_EXPLICIT_RE);
  if (explicit) {
    const rest = (explicit[2] ?? "").trim();
    const num = explicit[1] ? Number(explicit[1]) : null;
    return { rest, kind: "explicit", number: Number.isFinite(num) ? num : null };
  }
  const numbered = line.match(Q_NUMBER_RE) ?? line.match(Q_NUMBER_DASH_RE);
  if (numbered && (numbered[2] ?? "").trim()) {
    return { rest: numbered[2].trim(), kind: "number", number: Number(numbered[1]) };
  }
  return null;
}

function extractInlinePoints(text: string): { text: string; points: number | null } {
  const m = text.match(INLINE_POINTS_RE);
  if (!m) return { text, points: null };
  const n = parseNumber(m[1]);
  return { text: text.slice(0, m.index).trim(), points: Number.isFinite(n) ? n : null };
}

function finalizeBlock(block: Block): { draft?: ImportDraft; error?: string } {
  const source = `سطر ${block.lineNo}`;
  const joined = block.questionLines.join(" ").replace(/\s+/g, " ").trim();
  if (!joined && block.options.length === 0) return {};

  const inline = extractInlinePoints(joined);
  const question = inline.text;
  if (!question) return { error: `${source}: نص السؤال فاضي` };

  const optTexts = block.options.map((o) => o.text);
  const markedIdx = block.options.findIndex((o) => o.marked);

  const tfAnswer = resolveCorrectIndex(block.answerRaw, ["صح", "خطأ"], "true_false");
  let type: ImportQuestionType | null = block.explicitType;
  if (!type) type = inferType(optTexts, block.answerRaw);

  const rawPoints = block.pointsRaw ? parseNumber(block.pointsRaw) : inline.points;
  const points = rawPoints !== null && rawPoints !== undefined ? rawPoints : DEFAULT_POINTS[type];

  if (type === "true_false") {
    let correct = tfAnswer;
    if (correct < 0 && markedIdx >= 0) {
      correct = resolveCorrectIndex(optTexts[markedIdx] ?? "", ["صح", "خطأ"], "true_false");
    }
    return { draft: makeDraft(type, question, [], correct, points, source) };
  }
  if (type === "essay") {
    return { draft: makeDraft(type, question, [], 0, points, source) };
  }

  const ansIdx = resolveCorrectIndex(block.answerRaw, optTexts, "mcq");
  const correct = ansIdx >= 0 ? ansIdx : markedIdx;
  return { draft: makeDraft("mcq", question, optTexts, correct, points, source) };
}

function parseBlocks(lines: string[]): ImportParseResult {
  const drafts: ImportDraft[] = [];
  const errors: string[] = [];
  let block: Block | null = null;
  // ترقيم أول سؤال في البلوك الحالي (يساعدنا نفرّق بين خيارات مرقّمة 1) 2) وبين سؤال جديد مرقّم)
  let blockNumber: number | null = null;
  // آخر رقم خيار مرقّم اتقري (1) 2) 3) جوه نفس السؤال) عشان منغلطش ونعتبره سؤال جديد
  let lastOptionNumber: number | null = null;
  // بعض الملفات (خصوصًا Word) بتحط سطر فاضي بين كل فقرة — مش معنى ده دائمًا إن السؤال خلص
  let pendingBlank = false;

  const finish = () => {
    if (!block) return;
    const res = finalizeBlock(block);
    if (res.draft) drafts.push(res.draft);
    if (res.error) errors.push(res.error);
    block = null;
  };

  const start = (lineNo: number): Block => {
    lastOptionNumber = null;
    const next: Block = {
      lineNo,
      questionLines: [],
      options: [],
      answerRaw: "",
      pointsRaw: "",
      explicitType: null,
    };
    block = next;
    return next;
  };

  const consumeLeading = (line: string) => {
    const tp = extractTypePrefix(line);
    if (tp) {
      block!.explicitType = tp.type;
      if (tp.rest) block!.questionLines.push(tp.rest);
    } else if (line.trim()) {
      block!.questionLines.push(line.trim());
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const line = lines[i].trim();
    if (!line) {
      // منقفلش البلوك فورًا؛ بنستنى نشوف السطر الجاي: لو سؤال جديد نقسم،
      // لو سطر إجابة/درجة/خيار أو تكملة سؤال نكمّل عادي.
      if (block) pendingBlank = true;
      continue;
    }

    const hadBlank = pendingBlank;
    pendingBlank = false;
    const q = matchQuestionStart(line);

    if (!block) {
      start(lineNo);
      blockNumber = q?.number ?? null;
      consumeLeading(q ? q.rest : line);
      continue;
    }

    const current = block as Block;

    // سطر الإجابة والدرجة (بيتعلقوا بالسؤال الحالي حتى لو قبلهم سطر فاضي)
    const ans = line.match(ANSWER_LINE_RE);
    if (ans) {
      const val = (ans[1] ?? "").trim();
      current.answerRaw = current.answerRaw ? `${current.answerRaw} ${val}`.trim() : val;
      continue;
    }
    const pts = line.match(POINTS_LINE_RE);
    if (pts) {
      current.pointsRaw = pts[1] ?? "";
      continue;
    }

    const tp = q ? null : extractTypePrefix(line);
    const hasContent =
      current.questionLines.length > 0 || current.options.length > 0 || current.answerRaw !== "";
    const complete = current.answerRaw !== "" || current.options.some((o) => o.marked);
    const blockHasInlinePoints = current.questionLines.some((l) => INLINE_POINTS_RE.test(l.trim()));
    const opt = parseOptionLine(line);

    // البلوك بقى "مكتمل بما يكفي" للفصل عند سطر فاضي أو سؤال مرقّم جديد
    const completeForBreak = complete || current.options.length >= 2 || blockHasInlinePoints;

    // سطر "نوع السؤال: مقالي" لوحده
    if (tp && !tp.rest) {
      if (hasContent) {
        finish();
        start(lineNo).explicitType = tp.type;
        blockNumber = null;
      } else {
        current.explicitType = tp.type;
      }
      continue;
    }

    // سؤال جديد مرقّم (2. ...) بعد ما ظهر سؤال مرقّم (1. ...) من غير خيارات
    const looksLikeNextNumberedQuestion =
      q !== null &&
      q.number !== null &&
      blockNumber !== null &&
      q.number > blockNumber &&
      current.options.length === 0;

    // خيار مرقّم متسلسل (1) 2) 3) ...) والسؤال لسه مخلّصش → مش سؤال جديد
    const isSequentialNumberedOption =
      !complete &&
      q !== null &&
      q.number !== null &&
      lastOptionNumber !== null &&
      q.number === lastOptionNumber + 1;

    // بداية سؤال جديد بسطر نوع-سؤال أو ترقيم صريح (س:) أو ترقيم بعد اكتمال السؤال
    const isNewQuestion =
      hasContent &&
      ((q !== null && q.kind === "explicit" && !isSequentialNumberedOption) ||
        (looksLikeNextNumberedQuestion && !isSequentialNumberedOption) ||
        (q !== null &&
          !isSequentialNumberedOption &&
          (complete ||
            current.options.length >= 2 ||
            (hadBlank && completeForBreak) ||
            (hadBlank && current.options.length === 0 && current.explicitType !== null))) ||
        (tp !== null &&
          Boolean(tp.rest) &&
          (complete || current.options.length >= 2 || hadBlank)) ||
        (hadBlank && completeForBreak && !opt && q === null && tp === null));

    if (isNewQuestion) {
      finish();
      start(lineNo);
      blockNumber = q?.number ?? null;
      consumeLeading(q ? q.rest : line);
      continue;
    }

    // بلوك لسه فيه نوع بس (من غير نص سؤال) وجاله سطر مرقّم → نص السؤال
    if (!hasContent && q) {
      if (q.number !== null) blockNumber = q.number;
      consumeLeading(q.rest);
      continue;
    }

    // خيار؟
    if (opt) {
      current.options.push(opt);
      if (q && q.number !== null) lastOptionNumber = q.number;
      continue;
    }

    // سطر مرقّم مالوش علامة خيار واضحة جوه سؤال → نعتبره خيار برضه
    if (q) {
      current.options.push({ text: q.rest, marked: false });
      if (q.number !== null) lastOptionNumber = q.number;
      continue;
    }

    // سطر تكملة (سؤال أو خيار متعدد الأسطر)
    if (current.options.length > 0) {
      const last = current.options[current.options.length - 1];
      last.text = `${last.text} ${line}`.replace(/\s+/g, " ").trim();
    } else {
      current.questionLines.push(line);
    }
  }

  finish();
  return finalizeResult(drafts, errors);
}

function splitDelimitedLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delim) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

export function parseQuestionsFromText(text: string): ImportParseResult {
  const normalized = String(text ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n").map((l) =>
    stripBidi(l)
      .replace(/\u00a0/g, " ")
      .trimEnd(),
  );
  const nonEmpty = lines.filter((l) => l.trim());
  if (nonEmpty.length === 0) return { drafts: [], errors: [] };

  // 1) جدول ملصوق من Excel (فواصل Tab)
  const tabLines = nonEmpty.filter((l) => l.split("\t").length >= 3);
  if (tabLines.length >= 2 && tabLines.length >= nonEmpty.length * 0.6) {
    return parseImportRows(nonEmpty.map((l) => l.split("\t")));
  }

  // 2) CSV بفاصلة أو فاصلة منقوطة مع هيدر واضح
  const firstLine = nonEmpty[0] ?? "";
  const delim =
    firstLine.includes(";") && !firstLine.includes(",")
      ? ";"
      : firstLine.includes(",")
        ? ","
        : null;
  if (delim) {
    const firstCells = splitDelimitedLine(firstLine, delim).map(cleanCell);
    if (detectHeaderMap(firstCells)) {
      return parseImportRows(nonEmpty.map((l) => splitDelimitedLine(l, delim)));
    }
  }

  // 3) صيغة الأسئلة النصية (Word / PDF / لصق)
  return parseBlocks(lines);
}

/* ------------------------------ التحقق النهائي ------------------------------ */

export function validateImportDraft(draft: ImportDraft): ImportValidation {
  if (!draft || typeof draft !== "object") {
    return { ok: false, error: "بيانات السؤال غير صالحة" };
  }
  const type = draft.question_type;
  if (type !== "mcq" && type !== "true_false" && type !== "essay") {
    return { ok: false, error: "نوع السؤال غير معروف" };
  }

  const text = cleanCell(draft.question_text).replace(/[ \t]+/g, " ");
  if (!text) return { ok: false, error: "نص السؤال فاضي" };
  if (text.length > MAX_QUESTION_TEXT_LENGTH) {
    return { ok: false, error: `نص السؤال طويل جدًا (${MAX_QUESTION_TEXT_LENGTH} حرف كحد أقصى)` };
  }

  const rawPoints = Number(draft.points);
  if (!Number.isFinite(rawPoints) || rawPoints <= 0) {
    return { ok: false, error: "درجة السؤال لازم تكون رقم أكبر من صفر" };
  }
  const points = Math.round(rawPoints * 100) / 100;
  if (points > MAX_POINTS) {
    return { ok: false, error: `درجة السؤال كبيرة جدًا (الحد الأقصى ${MAX_POINTS})` };
  }

  if (type === "essay") {
    return {
      ok: true,
      value: { question_type: type, question_text: text, options: [], correct_option: 0, points },
    };
  }

  if (type === "true_false") {
    const correct = Number(draft.correct_option);
    if (correct !== 0 && correct !== 1) {
      return { ok: false, error: "حدد الإجابة الصحيحة: صح أو خطأ" };
    }
    return {
      ok: true,
      value: {
        question_type: type,
        question_text: text,
        options: ["صح", "خطأ"],
        correct_option: correct,
        points,
      },
    };
  }

  const rawOpts = Array.isArray(draft.options)
    ? draft.options.map((o) => cleanCell(o).replace(/\s+/g, " "))
    : [];
  let end = rawOpts.length;
  while (end > 0 && !rawOpts[end - 1]) end -= 1;
  const opts = rawOpts.slice(0, end);

  if (opts.length < 2) return { ok: false, error: "لازم اختيارين على الأقل" };
  if (opts.length > 4) return { ok: false, error: "أقصى عدد اختيارات 4" };
  if (opts.some((o) => !o))
    return { ok: false, error: "املأ الاختيارات بالترتيب من غير ما تسيب اختيار فاضي في النص" };
  if (opts.some((o) => o.length > MAX_OPTION_LENGTH))
    return { ok: false, error: "نص أحد الاختيارات طويل جدًا" };

  const correct = Number(draft.correct_option);
  if (!Number.isInteger(correct) || correct < 0 || correct >= opts.length) {
    return { ok: false, error: "حدد الإجابة الصحيحة من الاختيارات" };
  }

  return {
    ok: true,
    value: {
      question_type: "mcq",
      question_text: text,
      options: opts,
      correct_option: correct,
      points,
    },
  };
}

export function validateImportDrafts(drafts: ImportDraft[]): {
  values: ImportQuestion[];
  errors: Array<{ index: number; error: string }>;
} {
  const values: ImportQuestion[] = [];
  const errors: Array<{ index: number; error: string }> = [];
  drafts.forEach((d, index) => {
    const res = validateImportDraft(d);
    if (res.ok) values.push(res.value);
    else errors.push({ index, error: res.error });
  });
  return { values, errors };
}
