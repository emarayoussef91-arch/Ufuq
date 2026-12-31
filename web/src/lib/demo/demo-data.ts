import type {
  Category,
  CourseCardData,
  CourseDetail,
  CourseTeacher,
  LessonOutline,
  SectionWithLessons,
} from "../types/index.ts";

export const demoCategories: Category[] = [
  { id: 1, name: "رياضيات", slug: "math", icon: "📐", sort_order: 1 },
  { id: 2, name: "فيزياء", slug: "physics", icon: "⚛️", sort_order: 2 },
  { id: 3, name: "كيمياء", slug: "chemistry", icon: "🧪", sort_order: 3 },
  { id: 4, name: "أحياء", slug: "biology", icon: "🧬", sort_order: 4 },
  { id: 9, name: "العلوم", slug: "science", icon: "🔬", sort_order: 5 },
  { id: 5, name: "لغة عربية", slug: "arabic", icon: "📖", sort_order: 6 },
  { id: 6, name: "لغة إنجليزية", slug: "english", icon: "🇬🇧", sort_order: 7 },
  { id: 7, name: "تاريخ", slug: "history", icon: "🏛️", sort_order: 8 },
  { id: 8, name: "برمجة", slug: "programming", icon: "💻", sort_order: 9 },
];

type DemoTeacher = CourseTeacher & {
  bio: string;
  subject: string;
  experience_years: number;
  is_approved: boolean;
  courses_count: number;
};

export const demoTeachers: DemoTeacher[] = [
  {
    id: "11111111-1111-1111-1111-111111111111",
    full_name: "أحمد محمود",
    subject: "الرياضيات",
    bio: "مدرس أول رياضيات بخبرة أكثر من 12 سنة في تدريس المرحلة الثانوية، متخصص في التفاضل والتكامل والجبر.",
    experience_years: 12,
    is_approved: true,
    courses_count: 2,
  },
  {
    id: "22222222-2222-2222-2222-222222222222",
    full_name: "سارة علي",
    subject: "الفيزياء",
    bio: "مهندسة فيزياء ومدرسة ثانوية، بتبسط الفيزياء بالتجارب والأمثلة من الحياة اليومية.",
    experience_years: 8,
    is_approved: true,
    courses_count: 1,
  },
  {
    id: "33333333-3333-3333-3333-333333333333",
    full_name: "محمود حسن",
    subject: "البرمجة وعلوم الحاسب",
    bio: "مطور برمجيات ومدرس برمجة، متخصص في أساسيات البرمجة وعلوم البيانات للمبتدئين.",
    experience_years: 6,
    is_approved: true,
    courses_count: 1,
  },
  {
    id: "44444444-4444-4444-4444-444444444444",
    full_name: "منى إبراهيم",
    subject: "اللغة الإنجليزية",
    bio: "مدرسة إنجليزي معتمدة، بتركز على القواعد والمحادثة والاستعداد للامتحانات الدولية.",
    experience_years: 10,
    is_approved: true,
    courses_count: 1,
  },
];

type LessonSeed = [
  title: string,
  type: "video" | "pdf" | "text",
  minutes: number,
  preview?: boolean,
];

function makeSections(courseId: string, defs: [string, LessonSeed[]][]): SectionWithLessons[] {
  let sIdx = 0;
  return defs.map(([title, lessons], si) => {
    sIdx++;
    const sectionId = `${courseId.slice(0, 24)}-${String(sIdx).padStart(12, "0")}`;
    const built: LessonOutline[] = lessons.map(([lt, type, minutes, preview], li) => ({
      id: `${sectionId.slice(0, 24)}-${String(1000 + si * 100 + li).padStart(12, "0")}`,
      course_id: courseId,
      section_id: sectionId,
      title: lt,
      type,
      duration_seconds: minutes * 60,
      is_free_preview: !!preview,
      position: li,
    }));
    return { id: sectionId, course_id: courseId, title, position: si, lessons: built };
  });
}

type CourseSeed = {
  id: string;
  slug: string;
  title: string;
  short: string;
  description: string;
  teacher_id: string;
  category_id: number;
  price: number;
  published_at: string;
  sections: [string, LessonSeed[]][];
};

const seeds: CourseSeed[] = [
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1",
    slug: "math-3rd-secondary",
    title: "الرياضيات الشاملة — الصف الثالث الثانوي",
    short: "كورس كامل يغطي التفاضل والتكامل والجبر والهندسة الفراغية بأسلوب مبسط.",
    description:
      "كورس متكامل في الرياضيات للصف الثالث الثانوي، بيبدأ من الصفر ويغطي المنهج كله: التفاضل، التكامل، الجبر، الهندسة الفراغية، والإحصاء. كل درس فيه شرح مبسط وأمثلة محلولة وتدريبات على نمط الامتحانات مع مراجعات نهائية.",
    teacher_id: "11111111-1111-1111-1111-111111111111",
    category_id: 1,
    price: 650,
    published_at: "2026-11-20T10:00:00Z",
    sections: [
      [
        "التفاضل",
        [
          ["مقدمة في النهايات والاتصال", "video", 25, true],
          ["قوانين الاشتقاق", "video", 40],
          ["تطبيقات التفاضل — القيم العظمى والصغرى", "video", 35],
          ["ملزمة تدريبات التفاضل", "pdf", 0],
        ],
      ],
      [
        "التكامل",
        [
          ["التكامل غير المحدود", "video", 38],
          ["التكامل المحدود والمساحات", "video", 45],
          ["مراجعة نهائية على التكامل", "text", 15],
        ],
      ],
      [
        "الجبر والهندسة الفراغية",
        [
          ["الأعداد المركبة", "video", 30],
          ["المتتابعات والمتسلسلات", "video", 32],
          ["الهندسة الفراغية — المستقيمات والمستويات", "video", 50],
        ],
      ],
    ],
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2",
    slug: "physics-3rd-secondary",
    title: "الفيزياء من الصفر — الصف الثالث الثانوي",
    short: "شرح الفيزياء بالتجارب والأمثلة مع حل مسائل الامتحانات السنوات السابقة.",
    description:
      "كورس فيزياء شامل للصف الثالث الثانوي بيغطي الكهربية والمغناطيسية والفيزياء الحديثة. الشرح مبني على الفهم مش الحفظ، مع تجارب عملية ومحاكاة، وحل امتحانات السنوات السابقة خطوة بخطوة.",
    teacher_id: "22222222-2222-2222-2222-222222222222",
    category_id: 2,
    price: 550,
    published_at: "2026-11-25T10:00:00Z",
    sections: [
      [
        "الكهرباء الساكنة",
        [
          ["الشحنة الكهربية وقانون كولوم", "video", 28, true],
          ["المجال الكهربي", "video", 34],
          ["المكثفات", "video", 40],
        ],
      ],
      [
        "الكهرباء التيارية والمغناطيسية",
        [
          ["قانون أوم والمقاومات", "video", 36],
          ["المجال المغناطيسي", "video", 42],
          ["ملزمة مسائل محلولة", "pdf", 0],
        ],
      ],
    ],
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa3",
    slug: "python-basics",
    title: "أساسيات البرمجة بلغة Python للمبتدئين",
    short: "ابدأ البرمجة من الصفر: المتغيرات، الشروط، اللوبات، الدوال، ومشاريع صغيرة.",
    description:
      "كورس عملي لتعلم البرمجة بلغة Python من الصفر. هتتعلم أساسيات البرمجة خطوة بخطوة مع تطبيقات ومشاريع صغيرة في كل قسم. مناسب للطلاب والمبتدئين تمامًا في البرمجة.",
    teacher_id: "33333333-3333-3333-3333-333333333333",
    category_id: 8,
    price: 400,
    published_at: "2026-12-01T10:00:00Z",
    sections: [
      [
        "الأساسيات",
        [
          ["تنصيب Python وكتابة أول برنامج", "video", 15, true],
          ["المتغيرات والعمليات الحسابية", "video", 22],
          ["السلاسل النصية", "video", 20],
        ],
      ],
      [
        "التحكم في مسار البرنامج",
        [
          ["جمل الشرط if و else", "video", 25],
          ["حلقات التكرار for و while", "video", 30],
          ["أمثلة محلولة", "text", 10],
        ],
      ],
      [
        "الدوال والمشاريع",
        [
          ["تعريف الدوال واستدعاؤها", "video", 26],
          ["مشروع: آلة حاسبة بسيطة", "video", 35],
        ],
      ],
    ],
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4",
    slug: "english-grammar-mastery",
    title: "قواعد اللغة الإنجليزية — من التأسيس للاحتراف",
    short: "كل قواعد الإنجليزي في مكان واحد: شرح مبسط + تدريبات + امتحانات دورية.",
    description:
      "كورس شامل لقواعد اللغة الإنجليزية بيبدأ من التأسيس صح ويغطي كل الأزمنة والجمل الشرطية والكلام المنقول والمبني للمجهول، مع تدريبات تفاعلية واختبارات في نهاية كل وحدة.",
    teacher_id: "44444444-4444-4444-4444-444444444444",
    category_id: 6,
    price: 350,
    published_at: "2026-12-05T10:00:00Z",
    sections: [
      [
        "الأزمنة",
        [
          ["Present Simple & Continuous", "video", 20, true],
          ["Past Simple & Continuous", "video", 25],
          ["Present Perfect", "video", 28],
        ],
      ],
      [
        "الجمل والتراكيب",
        [
          ["Conditionals — الجمل الشرطية", "video", 32],
          ["Passive Voice", "video", 26],
        ],
      ],
    ],
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa5",
    slug: "chemistry-3rd-secondary",
    title: "الكيمياء العضوية — الصف الثالث الثانوي",
    short: "شرح منهج الكيمياء العضوية بالتفاعلات والرسومات + بنك أسئلة شامل.",
    description:
      "كورس الكيمياء العضوية للثانوية العامة، بيغطي الهيدروكربونات والكحولات والأحماض والمركبات العضوية بالتفاعلات والقطع العضوية بطريقة مترابطة.",
    teacher_id: "22222222-2222-2222-2222-222222222222",
    category_id: 3,
    price: 500,
    published_at: "2026-12-10T10:00:00Z",
    sections: [
      [
        "الهيدروكربونات",
        [
          ["الألكانات", "video", 24, true],
          ["الألكينات والألكاينات", "video", 34],
        ],
      ],
      [
        "المركبات العضوية",
        [
          ["الكحولات والإيثرات", "video", 30],
          ["الأحماض الكربوكسيلية", "video", 28],
        ],
      ],
    ],
  },
  {
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa6",
    slug: "arabic-rhetoric-literature",
    title: "البلاغة والنصوص — اللغة العربية للثانوية العامة",
    short: "تشريح البلاغة والنصوص والقصة بأسلوب مبسط مع تدريبات على النمط الجديد.",
    description:
      "كورس اللغة العربية للثانوية العامة: البلاغة، الأدب، النصوص، النحو، والقراءة والقصة. شرح وافٍ مع نماذج امتحانات حديثة على النظام الجديد.",
    teacher_id: "11111111-1111-1111-1111-111111111111",
    category_id: 5,
    price: 300,
    published_at: "2026-12-15T10:00:00Z",
    sections: [
      [
        "البلاغة",
        [
          ["التشبيه والاستعارة", "video", 25, true],
          ["الكناية والمجاز المرسل", "video", 22],
        ],
      ],
      [
        "النصوص",
        [
          ["نصوص العصر الجاهلي", "video", 30],
          ["نصوص العصر الحديث", "video", 28],
        ],
      ],
    ],
  },
];

export const demoCourseDetails: CourseDetail[] = seeds.map((s) => {
  const sections = makeSections(s.id, s.sections);
  const lessons = sections.flatMap((sec) => sec.lessons);
  const cat = demoCategories.find((c) => c.id === s.category_id) ?? null;
  const t = demoTeachers.find((x) => x.id === s.teacher_id);
  return {
    id: s.id,
    teacher_id: s.teacher_id,
    category_id: s.category_id,
    title: s.title,
    slug: s.slug,
    description: s.description,
    thumbnail_url: null,
    price: s.price,
    status: "published",
    rejection_reason: null,
    commission_rate: null,
    created_at: s.published_at,
    published_at: s.published_at,
    teacher: t
      ? {
          id: t.id,
          full_name: t.full_name,
          subject: t.subject,
          bio: t.bio,
          experience_years: t.experience_years,
        }
      : null,
    category: cat,
    sections,
    lessons_count: lessons.length,
    total_minutes: Math.round(lessons.reduce((sum, l) => sum + (l.duration_seconds ?? 0), 0) / 60),
  };
});

export const demoCourses: CourseCardData[] = demoCourseDetails.map(
  ({ sections: _sections, ...rest }) => rest,
);
