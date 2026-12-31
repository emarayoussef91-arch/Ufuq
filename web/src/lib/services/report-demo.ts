import { demoCourseDetails } from "../demo/demo-data.ts";
import {
  buildAssignmentReport,
  buildCourseReport,
  buildQuizReport,
  clampPercent,
  roundTo,
  type AssignmentReport,
  type CourseReport,
  type QuizReport,
  type ReportAssignmentSubmission,
  type ReportQuestion,
  type ReportQuizAttempt,
  type ReportStudent,
} from "../utils/report-utils.ts";
import type {
  AssignmentReportMeta,
  AssignmentReportPayload,
  CourseReportPayload,
  QuizReportMeta,
  QuizReportPayload,
  ReportCourseCard,
  ReportCourseList,
} from "../types/report-types.ts";

// ============================================================
//  بيانات تجريبية لتقارير الدرجات (تشتغل بس لما Supabase مش متظبط)
//  - 120 طالب مثلًا للكورس الأول، امتحانات وواجبات بحالات مختلفة
//    (معتمد / بانتظار الاعتماد / قيد التصحيح / لم يبدأ / لم يسلّم / جارية)
//  - كلها مولّدة بشكل ثابت (Seeded) عشان كل فتحة تطلع بنفس الأرقام
// ============================================================

/* ------------------------------ مولّد أرقام عشوائية ثابت ------------------------------ */

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  "يوسف",
  "مريم",
  "أحمد",
  "سلمى",
  "عمر",
  "نور",
  "كريم",
  "هبة",
  "زياد",
  "ملك",
  "حسن",
  "جنى",
  "علي",
  "ريم",
  "مصطفى",
  "لمار",
  "طه",
  "حلا",
  "إبراهيم",
  "دينا",
  "أدهم",
  "سارة",
  "خالد",
  "فاطمة",
  "مازن",
  "ندى",
  "ياسين",
  "هاجر",
  "سيف",
  "آية",
  "مؤمن",
  "رقية",
  "حمزة",
  "تسنيم",
  "بلال",
  "أميرة",
  "أنس",
  "شهد",
  "زياد",
  "مها",
];

const FAMILY_NAMES = [
  "محمد",
  "محمود",
  "عبدالله",
  "السيد",
  "إبراهيم",
  "حسن",
  "علي",
  "عبدالرحمن",
  "فؤاد",
  "سعيد",
  "شعبان",
  "طلعت",
  "منصور",
  "الشناوي",
  "العدوي",
  "صقر",
  "بدوي",
  "الغندور",
  "سليمان",
  "فرغلي",
  "حجازي",
  "الديب",
  "عثمان",
  "رشدي",
  "النجار",
  "عرفة",
  "الشامي",
  "الحريري",
  "درويش",
  "البيلي",
];

const ESSAY_ANSWERS = [
  "أفكك الدالة إلى حاصل ضرب دالتين، ثم أطبق قاعدة الضرب: مشتقة الأولى × الثانية + الأولى × مشتقة الثانية، وبعدين أبسّط.",
  "أستخدم تعريف المشتقة أو القواعد الأساسية: مشتقة x² هي 2x، ومشتقة الثابت صفر، ثم أعوض بالقيمة المطلوبة.",
  "الحل: نوجد الدالة الأصلية أولًا، ثم نعوض بحدود التكامل (من 0 إلى 2) ونطرح: 8/3 − 0 = 8/3 وحدة مساحة.",
  "نلاحظ أن المقام يمكن تحليله، ثم نختصر العامل المشترك قبل التعويض المباشر في النهاية.",
  "أرسم المنحنى وأحدد المنطقة المطلوبة، ثم أحسب التكامل المحدد وأاخد القيمة المطلقة للناتج لأنه يمثل مساحة.",
  "أطبق قاعدة السلسلة: مشتقة الخارج × مشتقة الداخل، وأراجع الحساب خطوة بخطوة.",
];

const FEEDBACK_HIGH = [
  "حل ممتاز ومتعوب عليه، استمر على نفس المستوى 🌟",
  "إجابة ممتازة ومنظمة، بس راجع الوحدة النهائية في الناتج.",
  "شغل رائع! خطوات الحل واضحة ومبررة.",
];
const FEEDBACK_MID = [
  "حل جيد، راجع الخطوة الأخيرة في التبسيط.",
  "فهمك للأساس سليم، تدرب أكتر على مسائل قاعدة الضرب.",
  "إجابة مقبولة، انتبه للإشارات السالبة.",
];
const FEEDBACK_LOW = [
  "محتاج تراجع الدرس تاني وتجيلي في الحصة الجاية نراجع مع بعض.",
  "الحل ناقص، ابدأ بكتابة القوانين المستخدمة قبل التعويض.",
  "حاول تعيد الواجب بعد مراجعة الأمثلة المحلولة.",
];

/* ------------------------------ تعريفات الأمثلة ------------------------------ */

type DemoQuestionDef = {
  text: string;
  type: "mcq" | "true_false" | "essay";
  options?: string[];
  correct?: number;
  points: number;
  difficulty: number;
};

type DemoQuizDef = {
  n: number;
  title: string;
  description: string;
  pass: number;
  maxAttempts: number;
  timeLimit: number | null;
  published: boolean;
  /** موعد بداية التوليد (ISO) — null = مفيش محاولات (مسودة) */
  base: string | null;
  questions: DemoQuestionDef[];
};

type DemoAssignmentDef = {
  n: number;
  title: string;
  description: string;
  max: number;
  due: string;
  published: boolean;
  /** يرجع排行/ميعاد التسليم أو null لو الطالب مش هيسلّم */
  submitOffsetDays: (i: number) => number | null;
  pending: (i: number) => boolean;
};

const QUIZ_DEFS: DemoQuizDef[] = [
  {
    n: 1,
    title: "امتحان التفاضل — الوحدة الأولى",
    description: "امتحان شهري على قواعد الاشتقاق وتطبيقاتها.",
    pass: 60,
    maxAttempts: 2,
    timeLimit: 45,
    published: true,
    base: "2026-12-05T13:00:00Z",
    questions: [
      {
        text: "المشتقة الأولى للدالة f(x) = 3x² + 2x هي:",
        type: "mcq",
        options: ["6x + 2", "3x + 2", "6x", "6x² + 2"],
        correct: 0,
        points: 5,
        difficulty: 0.85,
      },
      {
        text: "مشتقة الثابت دائمًا تساوي صفرًا.",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 0,
        points: 3,
        difficulty: 0.9,
      },
      {
        text: "إذا كانت f(x) = x³ فإن f′(2) تساوي:",
        type: "mcq",
        options: ["6", "8", "12", "4"],
        correct: 2,
        points: 5,
        difficulty: 0.6,
      },
      {
        text: "قاعدة الضرب لمشتقة (f × g) هي:",
        type: "mcq",
        options: ["f′g + fg′", "f′g′", "f′g − fg′", "f′ + g′"],
        correct: 0,
        points: 5,
        difficulty: 0.55,
      },
      {
        text: "ميل المماس لمنحنى الدالة عند نقطة يساوي قيمة المشتقة عند تلك النقطة.",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 0,
        points: 2,
        difficulty: 0.8,
      },
      {
        text: "اشرح بخطواتك كيف تحسب مشتقة الدالة f(x) = (x² + 1)(x − 3) باستخدام قاعدة الضرب.",
        type: "essay",
        points: 10,
        difficulty: 0.65,
      },
    ],
  },
  {
    n: 2,
    title: "امتحان التكامل — الوحدة الثانية",
    description: "امتحان على التكامل غير المحدد والمحدد وتطبيقاته.",
    pass: 60,
    maxAttempts: 1,
    timeLimit: 40,
    published: true,
    base: "2026-12-13T13:00:00Z",
    questions: [
      {
        text: "ناتج التكامل ∫ 2x dx يساوي:",
        type: "mcq",
        options: ["x² + C", "2x² + C", "x + C", "2 + C"],
        correct: 0,
        points: 5,
        difficulty: 0.75,
      },
      {
        text: "النهاية lim x→0 sin(x)/x تساوي:",
        type: "mcq",
        options: ["0", "1", "∞", "غير موجودة"],
        correct: 1,
        points: 5,
        difficulty: 0.5,
      },
      {
        text: "التكامل المحدد يعطي مساحة تحت المنحنى (مع مراعاة الإشارة).",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 0,
        points: 3,
        difficulty: 0.85,
      },
      {
        text: "إذا كانت f(x) = x² فإن f″(x) تساوي:",
        type: "mcq",
        options: ["2x", "2", "x", "0"],
        correct: 1,
        points: 4,
        difficulty: 0.7,
      },
      {
        text: "احسب المساحة المحصورة بين المنحنى y = x² والمحور x من x = 0 إلى x = 2.",
        type: "essay",
        points: 8,
        difficulty: 0.55,
      },
    ],
  },
  {
    n: 3,
    title: "اختبار سريع — النهايات",
    description: "اختبار قصير على مفهوم النهاية واتصال الدوال.",
    pass: 50,
    maxAttempts: 3,
    timeLimit: null,
    published: true,
    base: "2026-12-18T15:00:00Z",
    questions: [
      {
        text: "قيمة النهاية lim x→2 (x² + 1) تساوي:",
        type: "mcq",
        options: ["4", "5", "3", "9"],
        correct: 1,
        points: 2,
        difficulty: 0.8,
      },
      {
        text: "إذا كانت الدالة متصلة عند نقطة فإن النهاية عندها تساوي قيمة الدالة.",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 0,
        points: 1,
        difficulty: 0.75,
      },
      {
        text: "النهاية lim x→∞ (1/x) تساوي:",
        type: "mcq",
        options: ["0", "1", "∞", "−1"],
        correct: 0,
        points: 2,
        difficulty: 0.7,
      },
      {
        text: "النهاية موجودة دائمًا عند كل نقطة في مجال الدالة.",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 1,
        points: 1,
        difficulty: 0.6,
      },
    ],
  },
  {
    n: 4,
    title: "امتحان تجريبي — الوحدة الثالثة (مسودة)",
    description: "امتحان لسه تحت التجهيز — مش منشور للطلبة.",
    pass: 60,
    maxAttempts: 1,
    timeLimit: 30,
    published: false,
    base: null,
    questions: [
      {
        text: "مشتقة الدالة sin(x) هي:",
        type: "mcq",
        options: ["cos(x)", "−cos(x)", "sin(x)", "−sin(x)"],
        correct: 0,
        points: 4,
        difficulty: 0.8,
      },
      {
        text: "مشتقة الدالة cos(x) هي −sin(x).",
        type: "true_false",
        options: ["صح", "خطأ"],
        correct: 0,
        points: 2,
        difficulty: 0.8,
      },
      {
        text: "اشرح متى نستخدم قاعدة السلسلة في الاشتقاق مع مثال.",
        type: "essay",
        points: 9,
        difficulty: 0.6,
      },
    ],
  },
];

const ASSIGNMENT_DEFS: DemoAssignmentDef[] = [
  {
    n: 1,
    title: "واجب الوحدة الأولى — تمارين التفاضل",
    description: "حل تمارين الكتاب المدرسي من صفحة 42 إلى 45.",
    max: 20,
    due: "2026-12-08T20:00:00Z",
    published: true,
    submitOffsetDays: (i) => {
      if (i % 10 === 0) return null; // ~10% لم يسلّموا
      if (i % 11 === 3) return 3.2; // متأخر
      return 1.4 + (i % 3);
    },
    pending: (i) => i % 8 === 2,
  },
  {
    n: 2,
    title: "مشروع — تطبيقات المشتقات في الحياة اليومية",
    description: "مشروع بحثي قصير + عرض تقديمي عن تطبيق عملي للمشتقات.",
    max: 30,
    due: "2026-12-18T20:00:00Z",
    published: true,
    submitOffsetDays: (i) => {
      if (i % 3 === 0 || i % 11 === 5) return null;
      if (i % 4 === 1) return 2.6; // متأخر
      return 2 + (i % 4);
    },
    pending: (i) => i % 16 === 4,
  },
  {
    n: 3,
    title: "واجب إضافي اختياري — أسئلة تفوق",
    description: "أسئلة إثرائية اختيارية لرفع المستوى.",
    max: 10,
    due: "2027-01-04T20:00:00Z",
    published: true,
    submitOffsetDays: (i) => (i % 6 === 1 ? 6 : null), // ~17% فقط سلّموا
    pending: (i) => i % 12 === 7,
  },
];

/* ------------------------------ هيكل البيانات التجريبية ------------------------------ */

type DemoQuiz = {
  meta: QuizReportMeta;
  questions: ReportQuestion[];
  attempts: ReportQuizAttempt[];
};

type DemoAssignment = {
  meta: AssignmentReportMeta;
  submissions: ReportAssignmentSubmission[];
};

type DemoDataset = {
  course: (typeof demoCourseDetails)[number];
  students: ReportStudent[];
  quizzes: DemoQuiz[];
  assignments: DemoAssignment[];
};

const datasetCache = new Map<string, DemoDataset>();

function demoQuizId(courseId: string, n: number): string {
  return `demo-quiz-${courseId.slice(-2)}-${n}`;
}

function demoAssignmentId(courseId: string, n: number): string {
  return `demo-assignment-${courseId.slice(-2)}-${n}`;
}

function addHours(iso: string, hours: number): string {
  return new Date(Date.parse(iso) + hours * 3600 * 1000).toISOString();
}

function addDays(iso: string, days: number): string {
  return addHours(iso, days * 24);
}

function pick<T>(list: T[], index: number): T {
  const safe = ((index % list.length) + list.length) % list.length;
  return list[safe];
}

function buildQuestions(def: DemoQuizDef): ReportQuestion[] {
  return def.questions.map((q, idx) => ({
    id: `q-${def.n}-${idx + 1}`,
    question_text: q.text,
    question_type: q.type,
    options:
      q.type === "essay" ? [] : (q.options ?? (q.type === "true_false" ? ["صح", "خطأ"] : [])),
    correct_option: q.type === "essay" ? 0 : (q.correct ?? 0),
    points: q.points,
    position: idx + 1,
  }));
}

type AttemptBuildOptions = {
  quizId: string;
  studentId: string;
  attemptNumber: number;
  def: DemoQuizDef;
  questions: ReportQuestion[];
  ability: number;
  rng: () => number;
  index: number;
  submittedAt: string | null;
  released: boolean;
  /** تصحيح المقالي (لو false: المقالي تفضل بدون درجة) */
  gradeEssay: boolean;
  qualityFactor?: number;
};

function buildAttempt(opts: AttemptBuildOptions): ReportQuizAttempt {
  const { def, questions, ability, rng, index, submittedAt, released } = opts;
  const answers: Record<string, number | string> = {};
  const essayScores: Record<string, number> = {};
  let score = 0;
  let maxScore = 0;

  questions.forEach((q, qi) => {
    const qDef = def.questions[qi];
    maxScore += qDef.points;
    if (!submittedAt) return; // محاولة جارية — مفيش إجابات مُسلّمة
    if (qDef.type === "essay") {
      answers[q.id] = pick(ESSAY_ANSWERS, index + qi + def.n * 3);
      if (opts.gradeEssay) {
        const factor =
          ((opts.qualityFactor ?? 1) *
            clampPercent(ability * (0.7 + qDef.difficulty * 0.5) * 100)) /
          100;
        const raw = clampPercent((factor + (rng() - 0.5) * 0.14) * 100) / 100;
        const sc = roundTo(raw * qDef.points * 2, 0) / 2;
        const bounded = Math.min(qDef.points, Math.max(0, sc));
        essayScores[q.id] = bounded;
        score += bounded;
      }
      return;
    }
    const optionCount = qDef.options ? qDef.options.length : 2;
    const correct = qDef.correct ?? 0;
    const roll = rng();
    const correctProb = clampPercent(ability * (0.45 + qDef.difficulty * 0.65) * 100) / 100;
    if (roll < 0.04) return; // ساب السؤال فاضي
    let chosen = correct;
    if (roll > correctProb) {
      // اختيار خاطئ
      const wrongPool = Array.from({ length: optionCount }, (_v, oi) => oi).filter(
        (oi) => oi !== correct,
      );
      chosen = pick(wrongPool, Math.floor(rng() * wrongPool.length));
    }
    answers[q.id] = chosen;
    if (chosen === correct) score += qDef.points;
  });

  maxScore = roundTo(maxScore, 2);
  score = roundTo(score, 2);
  const percent = maxScore > 0 ? roundTo((score / maxScore) * 100, 2) : 0;
  const passed = percent >= def.pass;
  const createdAt = submittedAt ?? addDays(def.base ?? "2026-12-18T15:00:00Z", (index % 3) + 1);
  const releasedAt = released && submittedAt ? addDays(submittedAt, 1 + (index % 3)) : null;

  return {
    id: `${opts.quizId}-s${opts.index + 1}-a${opts.attemptNumber}`,
    quiz_id: opts.quizId,
    student_id: opts.studentId,
    answers,
    essay_scores: essayScores,
    results_released: submittedAt ? released : false,
    released_at: releasedAt,
    score: submittedAt ? score : 0,
    max_score: submittedAt ? maxScore : 0,
    percent: submittedAt ? percent : 0,
    passed: submittedAt ? passed : false,
    created_at: createdAt,
    started_at: createdAt,
    submitted_at: submittedAt,
    attempt_number: opts.attemptNumber,
  };
}

function buildDemoDataset(course: (typeof demoCourseDetails)[number]): DemoDataset {
  const short = course.id.slice(-2);
  const rng = makeRng(hashSeed(`ufuq-demo-report|${course.id}`));
  const studentCount = short === "a1" ? 120 : short === "a6" ? 75 : 60;

  // ---------- الطلبة ----------
  const usedNames = new Set<string>();
  const students: ReportStudent[] = [];
  const abilities: number[] = [];
  const enrollBase = Date.parse("2026-10-15T09:00:00Z");
  for (let i = 0; i < studentCount; i++) {
    let name = "";
    let guard = 0;
    do {
      name = `${pick(FIRST_NAMES, Math.floor(rng() * FIRST_NAMES.length))} ${pick(FAMILY_NAMES, Math.floor(rng() * FAMILY_NAMES.length))}`;
      guard += 1;
    } while (usedNames.has(name) && guard < 200);
    if (usedNames.has(name)) name = `${name} ${i + 1}`;
    usedNames.add(name);
    const serial = String(i + 1).padStart(3, "0");
    students.push({
      student_id: `demo-student-${short}-${serial}`,
      full_name: name,
      email: `student${serial}@ufuq.demo`,
      phone: `010${String(10000000 + Math.floor(rng() * 89999999)).slice(0, 8)}`,
      guardian_phone: `012${String(10000000 + Math.floor(rng() * 89999999)).slice(0, 8)}`,
      enrolled_at: new Date(enrollBase + Math.floor(rng() * 38) * 86400000).toISOString(),
    });
    abilities.push(0.28 + rng() * 0.68);
  }

  // ---------- الامتحانات ----------
  const quizzes: DemoQuiz[] = QUIZ_DEFS.map((def) => {
    const quizId = demoQuizId(course.id, def.n);
    const questions = buildQuestions(def);
    const attempts: ReportQuizAttempt[] = [];
    if (def.base) {
      students.forEach((student, i) => {
        const ability = abilities[i];
        const k = i + 1;
        // قواعد المشاركة
        let isNotStarted = false;
        let isInProgress = false;
        let isPending = false;
        if (def.n === 1) {
          isNotStarted = k % 13 === 0;
          isInProgress = !isNotStarted && k % 17 === 0;
        } else if (def.n === 2) {
          isNotStarted = k % 9 === 0;
          isInProgress = !isNotStarted && k % 21 === 0;
          isPending = k % 7 === 0;
        } else if (def.n === 3) {
          isNotStarted = k % 3 === 0 || k % 13 === 0;
          isInProgress = !isNotStarted && k % 23 === 0;
          isPending = k % 4 === 0;
        }
        const baseTime = addDays(def.base as string, (i % 3) + (def.n === 3 ? 1 : 0));
        if (isNotStarted || isInProgress) {
          if (isInProgress) {
            attempts.push(
              buildAttempt({
                quizId,
                studentId: student.student_id,
                attemptNumber: 1,
                def,
                questions,
                ability,
                rng,
                index: i,
                submittedAt: null,
                released: false,
                gradeEssay: false,
              }),
            );
          }
          return;
        }

        // محاولة أولى
        const firstSubmittedAt = addHours(baseTime, 9 + (i % 10));
        if (def.n === 1 && k % 7 === 1) {
          // طالب عنده محاولتين مُسلّمتين (الأحدث هي المحتسبة)
          attempts.push(
            buildAttempt({
              quizId,
              studentId: student.student_id,
              attemptNumber: 1,
              def,
              questions,
              ability: Math.max(0.2, ability - 0.22),
              rng,
              index: i,
              submittedAt: firstSubmittedAt,
              released: true,
              gradeEssay: true,
              qualityFactor: 0.9,
            }),
          );
          attempts.push(
            buildAttempt({
              quizId,
              studentId: student.student_id,
              attemptNumber: 2,
              def,
              questions,
              ability: ability + 0.08,
              rng,
              index: i,
              submittedAt: addDays(firstSubmittedAt, 2 + (i % 2)),
              released: true,
              gradeEssay: true,
              qualityFactor: 1.05,
            }),
          );
          return;
        }

        const essayIsPendingUngraded = isPending && k % 2 === 0;
        attempts.push(
          buildAttempt({
            quizId,
            studentId: student.student_id,
            attemptNumber: 1,
            def,
            questions,
            ability,
            rng,
            index: i,
            submittedAt: firstSubmittedAt,
            released: !isPending,
            gradeEssay: def.questions.some((q) => q.type === "essay") && !essayIsPendingUngraded,
          }),
        );
      });
    }

    const meta: QuizReportMeta = {
      id: quizId,
      title: def.title,
      description: def.description,
      pass_percent: def.pass,
      is_published: def.published,
      max_attempts: def.maxAttempts,
      time_limit_minutes: def.timeLimit,
      created_at: addDays(def.base ?? "2026-12-20T10:00:00Z", -4),
    };
    return { meta, questions, attempts };
  });

  // ---------- الواجبات ----------
  const assignments: DemoAssignment[] = ASSIGNMENT_DEFS.map((def) => {
    const assignmentId = demoAssignmentId(course.id, def.n);
    const submissions: ReportAssignmentSubmission[] = [];
    students.forEach((student, i) => {
      const offsetDays = def.submitOffsetDays(i + 1);
      if (offsetDays === null) return;
      const submittedAt = addDays(def.due, offsetDays);
      const isPending = def.pending(i + 1);
      const ability = abilities[i];
      const ratio =
        clampPercent((ability * (0.72 + 0.24 * rng()) + 0.06 + (def.n === 2 ? 0.05 : 0)) * 100) /
        100;
      const grade = roundTo(ratio * def.max * 2, 0) / 2;
      const feedbackPool =
        ratio >= 0.82 ? FEEDBACK_HIGH : ratio >= 0.55 ? FEEDBACK_MID : FEEDBACK_LOW;
      const graded = !isPending;
      submissions.push({
        id: `${assignmentId}-s${i + 1}`,
        assignment_id: assignmentId,
        student_id: student.student_id,
        submitted_at: submittedAt,
        grade: graded ? Math.min(def.max, Math.max(0, grade)) : null,
        feedback: graded ? pick(feedbackPool, i + def.n) : null,
        reviewed_at: graded ? addDays(submittedAt, 1.5 + (i % 2)) : null,
      });
    });

    const meta: AssignmentReportMeta = {
      id: assignmentId,
      title: def.title,
      description: def.description,
      max_grade: def.max,
      is_published: def.published,
      due_at: def.due,
      created_at: addDays(def.due, -7),
    };
    return { meta, submissions };
  });

  return { course, students, quizzes, assignments };
}

function getDataset(courseId: string): DemoDataset | null {
  const cached = datasetCache.get(courseId);
  if (cached) return cached;
  const course = demoCourseDetails.find((c) => c.id === courseId);
  if (!course) return null;
  const dataset = buildDemoDataset(course);
  datasetCache.set(courseId, dataset);
  return dataset;
}

function canAccess(dataset: DemoDataset, ownerId: string | null): boolean {
  // ownerId = null يعني أدمن (أي كورس)
  return ownerId === null || dataset.course.teacher_id === ownerId;
}

/* ------------------------------ الواجهات العامة ------------------------------ */

export function getDemoQuizReportPayload(
  quizId: string,
  ownerId: string | null,
): QuizReportPayload | null {
  for (const course of demoCourseDetails) {
    if (!quizId.startsWith(`demo-quiz-${course.id.slice(-2)}-`)) continue;
    const dataset = getDataset(course.id);
    if (!dataset || !canAccess(dataset, ownerId)) return null;
    const quiz = dataset.quizzes.find((q) => q.meta.id === quizId);
    if (!quiz) return null;
    const report: QuizReport = buildQuizReport({
      quiz: { pass_percent: quiz.meta.pass_percent, max_attempts: quiz.meta.max_attempts },
      questions: quiz.questions,
      students: dataset.students,
      attempts: quiz.attempts,
    });
    return {
      source: "demo",
      course: { id: dataset.course.id, title: dataset.course.title },
      quiz: quiz.meta,
      report,
      warnings: [],
      generatedAt: new Date().toISOString(),
    };
  }
  return null;
}

export function getDemoAssignmentReportPayload(
  assignmentId: string,
  ownerId: string | null,
): AssignmentReportPayload | null {
  for (const course of demoCourseDetails) {
    if (!assignmentId.startsWith(`demo-assignment-${course.id.slice(-2)}-`)) continue;
    const dataset = getDataset(course.id);
    if (!dataset || !canAccess(dataset, ownerId)) return null;
    const assignment = dataset.assignments.find((a) => a.meta.id === assignmentId);
    if (!assignment) return null;
    const report: AssignmentReport = buildAssignmentReport({
      assignment: { max_grade: assignment.meta.max_grade, due_at: assignment.meta.due_at },
      students: dataset.students,
      submissions: assignment.submissions,
      now: new Date().toISOString(),
    });
    return {
      source: "demo",
      course: { id: dataset.course.id, title: dataset.course.title },
      assignment: assignment.meta,
      report,
      warnings: [],
      generatedAt: new Date().toISOString(),
    };
  }
  return null;
}

export function getDemoCourseReportPayload(
  courseId: string,
  ownerId: string | null,
): CourseReportPayload | null {
  const dataset = getDataset(courseId);
  if (!dataset || !canAccess(dataset, ownerId)) return null;
  const publishedQuizzes = dataset.quizzes.filter((q) => q.meta.is_published);
  const publishedAssignments = dataset.assignments.filter((a) => a.meta.is_published);
  const report: CourseReport = buildCourseReport({
    students: dataset.students,
    quizzes: publishedQuizzes.map((q) => ({
      id: q.meta.id,
      title: q.meta.title,
      pass_percent: q.meta.pass_percent,
      max_attempts: q.meta.max_attempts,
    })),
    assignments: publishedAssignments.map((a) => ({
      id: a.meta.id,
      title: a.meta.title,
      max_grade: a.meta.max_grade,
      due_at: a.meta.due_at,
    })),
    quizAttempts: publishedQuizzes.flatMap((q) => q.attempts),
    submissions: publishedAssignments.flatMap((a) => a.submissions),
    now: new Date().toISOString(),
  });
  return {
    source: "demo",
    course: { id: dataset.course.id, title: dataset.course.title, status: dataset.course.status },
    quizzes: publishedQuizzes.map((q) => ({
      id: q.meta.id,
      title: q.meta.title,
      pass_percent: q.meta.pass_percent,
      is_published: q.meta.is_published,
    })),
    assignments: publishedAssignments.map((a) => ({
      id: a.meta.id,
      title: a.meta.title,
      max_grade: a.meta.max_grade,
      is_published: a.meta.is_published,
      due_at: a.meta.due_at,
    })),
    report,
    warnings: [],
    generatedAt: new Date().toISOString(),
  };
}

export function listDemoReportCourses(ownerId: string | null): ReportCourseList {
  const courses: ReportCourseCard[] = [];
  for (const course of demoCourseDetails) {
    if (ownerId !== null && course.teacher_id !== ownerId) continue;
    const dataset = getDataset(course.id);
    if (!dataset) continue;
    courses.push({
      id: course.id,
      title: course.title,
      status: course.status,
      studentsCount: dataset.students.length,
      quizzesCount: dataset.quizzes.filter((q) => q.meta.is_published).length,
      assignmentsCount: dataset.assignments.filter((a) => a.meta.is_published).length,
      quizzes: dataset.quizzes.map((q) => ({
        id: q.meta.id,
        title: q.meta.title,
        is_published: q.meta.is_published,
      })),
      assignments: dataset.assignments.map((a) => ({
        id: a.meta.id,
        title: a.meta.title,
        is_published: a.meta.is_published,
      })),
    });
  }
  return { demoMode: true, courses };
}
