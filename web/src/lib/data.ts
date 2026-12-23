export type Category = {
  id: number;
  name: string;
  slug: string;
  icon: string;
};

export type Teacher = {
  id: string;
  name: string;
  subject: string;
  bio: string;
  experienceYears: number;
  coursesCount: number;
  studentsCount: number;
  rating: number;
};

export type Lesson = {
  id: string;
  title: string;
  type: "video" | "pdf" | "text";
  durationMinutes: number;
  isFreePreview: boolean;
};

export type Section = {
  id: string;
  title: string;
  lessons: Lesson[];
};

export type Course = {
  id: string;
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  teacherId: string;
  categorySlug: string;
  price: number;
  oldPrice?: number;
  level: "مبتدئ" | "متوسط" | "متقدم";
  studentsCount: number;
  rating: number;
  ratingCount: number;
  totalHours: number;
  isFeatured?: boolean;
  gradient: string;
  sections: Section[];
};

export const categories: Category[] = [
  { id: 1, name: "رياضيات", slug: "math", icon: "📐" },
  { id: 2, name: "فيزياء", slug: "physics", icon: "⚛️" },
  { id: 3, name: "كيمياء", slug: "chemistry", icon: "🧪" },
  { id: 4, name: "أحياء", slug: "biology", icon: "🧬" },
  { id: 5, name: "لغة عربية", slug: "arabic", icon: "📖" },
  { id: 6, name: "لغة إنجليزية", slug: "english", icon: "🇬🇧" },
  { id: 7, name: "تاريخ", slug: "history", icon: "🏛️" },
  { id: 8, name: "برمجة", slug: "programming", icon: "💻" },
];

export const teachers: Teacher[] = [
  {
    id: "ahmed-mahmoud",
    name: "أحمد محمود",
    subject: "الرياضيات",
    bio: "مدرس أول رياضيات بخبرة أكثر من 12 سنة في تدريس المرحلة الثانوية، متخصص في التفاضل والتكامل والجبر.",
    experienceYears: 12,
    coursesCount: 3,
    studentsCount: 4200,
    rating: 4.9,
  },
  {
    id: "sara-ali",
    name: "سارة علي",
    subject: "الفيزياء",
    bio: "مهندسة فيزياء ومدرسة ثانوية، بتبسط الفيزياء بالتجارب والأمثلة من الحياة اليومية.",
    experienceYears: 8,
    coursesCount: 2,
    studentsCount: 2800,
    rating: 4.8,
  },
  {
    id: "mahmoud-hassan",
    name: "محمود حسن",
    subject: "البرمجة وعلوم الحاسب",
    bio: "مطور برمجيات ومدرس برمجة، متخصص في أساسيات البرمجة وعلوم البيانات للمبتدئين.",
    experienceYears: 6,
    coursesCount: 2,
    studentsCount: 1900,
    rating: 4.7,
  },
  {
    id: "mona-ibrahim",
    name: "منى إبراهيم",
    subject: "اللغة الإنجليزية",
    bio: "مدرسة إنجليزي معتمدة، بتركز على القواعد والمحادثة والاستعداد للامتحانات الدولية.",
    experienceYears: 10,
    coursesCount: 1,
    studentsCount: 3300,
    rating: 4.8,
  },
];

export const courses: Course[] = [
  {
    id: "c1",
    slug: "math-3rd-secondary",
    title: "الرياضيات الشاملة — الصف الثالث الثانوي",
    shortDescription: "كورس كامل يغطي التفاضل والتكامل والجبر والهندسة الفراغية بأسلوب مبسط.",
    description:
      "كورس متكامل في الرياضيات للصف الثالث الثانوي، بيبدأ من الصفر ويغطي المنهج كله: التفاضل، التكامل، الجبر، الهندسة الفراغية، والإحصاء. كل درس فيه شرح مبسط وأمثلة محلولة وتدريبات على نمط الامتحانات مع مراجعات نهائية.",
    teacherId: "ahmed-mahmoud",
    categorySlug: "math",
    price: 650,
    oldPrice: 900,
    level: "متقدم",
    studentsCount: 1240,
    rating: 4.9,
    ratingCount: 320,
    totalHours: 42,
    isFeatured: true,
    gradient: "from-indigo-500 to-violet-600",
    sections: [
      {
        id: "s1",
        title: "التفاضل",
        lessons: [
          { id: "l1", title: "مقدمة في النهايات والاتصال", type: "video", durationMinutes: 25, isFreePreview: true },
          { id: "l2", title: "قوانين الاشتقاق", type: "video", durationMinutes: 40, isFreePreview: false },
          { id: "l3", title: "تطبيقات التفاضل — القيم العظمى والصغرى", type: "video", durationMinutes: 35, isFreePreview: false },
          { id: "l4", title: "ملزمة تدريبات التفاضل", type: "pdf", durationMinutes: 0, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "التكامل",
        lessons: [
          { id: "l5", title: "التكامل غير المحدود", type: "video", durationMinutes: 38, isFreePreview: false },
          { id: "l6", title: "التكامل المحدود والمساحات", type: "video", durationMinutes: 45, isFreePreview: false },
          { id: "l7", title: "مراجعة نهائية على التكامل", type: "text", durationMinutes: 15, isFreePreview: false },
        ],
      },
      {
        id: "s3",
        title: "الجبر والهندسة الفراغية",
        lessons: [
          { id: "l8", title: "الأعداد المركبة", type: "video", durationMinutes: 30, isFreePreview: false },
          { id: "l9", title: "المتتابعات والمتسلسلات", type: "video", durationMinutes: 32, isFreePreview: false },
          { id: "l10", title: "الهندسة الفراغية — المستقيمات والمستويات", type: "video", durationMinutes: 50, isFreePreview: false },
        ],
      },
    ],
  },
  {
    id: "c2",
    slug: "physics-3rd-secondary",
    title: "الفيزياء من الصفر — الصف الثالث الثانوي",
    shortDescription: "شرح الفيزياء بالتجارب والأمثلة مع حل مسائل الامتحانات السنوات السابقة.",
    description:
      "كورس فيزياء شامل للصف الثالث الثانوي بيغطي الكهربية والمغناطيسية والفيزياء الحديثة. الشرح مبني على الفهم مش الحفظ، مع تجارب عملية ومحاكاة، وحل امتحانات السنوات السابقة خطوة بخطوة.",
    teacherId: "sara-ali",
    categorySlug: "physics",
    price: 550,
    oldPrice: 750,
    level: "متوسط",
    studentsCount: 860,
    rating: 4.8,
    ratingCount: 210,
    totalHours: 36,
    isFeatured: true,
    gradient: "from-sky-500 to-cyan-600",
    sections: [
      {
        id: "s1",
        title: "الكهرباء الساكنة",
        lessons: [
          { id: "l1", title: "الشحنة الكهربية وقانون كولوم", type: "video", durationMinutes: 28, isFreePreview: true },
          { id: "l2", title: "المجال الكهربي", type: "video", durationMinutes: 34, isFreePreview: false },
          { id: "l3", title: "المكثفات", type: "video", durationMinutes: 40, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "الكهرباء التيارية والمغناطيسية",
        lessons: [
          { id: "l4", title: "قانون أوم والمقاومات", type: "video", durationMinutes: 36, isFreePreview: false },
          { id: "l5", title: "المجال المغناطيسي", type: "video", durationMinutes: 42, isFreePreview: false },
          { id: "l6", title: "ملزمة مسائل محلولة", type: "pdf", durationMinutes: 0, isFreePreview: false },
        ],
      },
    ],
  },
  {
    id: "c3",
    slug: "python-basics",
    title: "أساسيات البرمجة بلغة Python للمبتدئين",
    shortDescription: "ابدأ البرمجة من الصفر: المتغيرات، الشروط، اللوبات، الدوال، ومشاريع صغيرة.",
    description:
      "كورس عملي لتعلم البرمجة بلغة Python من الصفر. هتتعلم أساسيات البرمجة خطوة بخطوة مع تطبيقات ومشاريع صغيرة في كل قسم. مناسب للطلاب والمبتدئين تمامًا في البرمجة.",
    teacherId: "mahmoud-hassan",
    categorySlug: "programming",
    price: 400,
    level: "مبتدئ",
    studentsCount: 720,
    rating: 4.7,
    ratingCount: 145,
    totalHours: 22,
    isFeatured: true,
    gradient: "from-emerald-500 to-teal-600",
    sections: [
      {
        id: "s1",
        title: "الأساسيات",
        lessons: [
          { id: "l1", title: "تنصيب Python وكتابة أول برنامج", type: "video", durationMinutes: 15, isFreePreview: true },
          { id: "l2", title: "المتغيرات والعمليات الحسابية", type: "video", durationMinutes: 22, isFreePreview: false },
          { id: "l3", title: "السلاسل النصية", type: "video", durationMinutes: 20, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "التحكم في مسار البرنامج",
        lessons: [
          { id: "l4", title: "جمل الشرط if و else", type: "video", durationMinutes: 25, isFreePreview: false },
          { id: "l5", title: "حلقات التكرار for و while", type: "video", durationMinutes: 30, isFreePreview: false },
          { id: "l6", title: "أمثلة محلولة", type: "text", durationMinutes: 10, isFreePreview: false },
        ],
      },
      {
        id: "s3",
        title: "الدوال والمشاريع",
        lessons: [
          { id: "l7", title: "تعريف الدوال واستدعاؤها", type: "video", durationMinutes: 26, isFreePreview: false },
          { id: "l8", title: "مشروع: آلة حاسبة بسيطة", type: "video", durationMinutes: 35, isFreePreview: false },
        ],
      },
    ],
  },
  {
    id: "c4",
    slug: "english-grammar-mastery",
    title: "قواعد اللغة الإنجليزية — من التأسيس للاحتراف",
    shortDescription: "كل قواعد الإنجليزي في مكان واحد: شرح مبسط + تدريبات + امتحانات دورية.",
    description:
      "كورس شامل لقواعد اللغة الإنجليزية بيبدأ من التأسيس صح ويغطي كل الأزمنة والجمل الشرطية والكلام المنقول والمبني للمجهول، مع تدريبات تفاعلية واختبارات في نهاية كل وحدة.",
    teacherId: "mona-ibrahim",
    categorySlug: "english",
    price: 350,
    oldPrice: 500,
    level: "متوسط",
    studentsCount: 1500,
    rating: 4.8,
    ratingCount: 410,
    totalHours: 28,
    isFeatured: false,
    gradient: "from-rose-500 to-pink-600",
    sections: [
      {
        id: "s1",
        title: "الأزمنة",
        lessons: [
          { id: "l1", title: "Present Simple & Continuous", type: "video", durationMinutes: 20, isFreePreview: true },
          { id: "l2", title: "Past Simple & Continuous", type: "video", durationMinutes: 25, isFreePreview: false },
          { id: "l3", title: "Present Perfect", type: "video", durationMinutes: 28, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "الجمل والتراكيب",
        lessons: [
          { id: "l4", title: "Conditionals — الجمل الشرطية", type: "video", durationMinutes: 32, isFreePreview: false },
          { id: "l5", title: "Passive Voice", type: "video", durationMinutes: 26, isFreePreview: false },
        ],
      },
    ],
  },
  {
    id: "c5",
    slug: "chemistry-3rd-secondary",
    title: "الكيمياء العضوية — الصف الثالث الثانوي",
    shortDescription: "شرح منهج الكيمياء العضوية بالتفاعلات والرسومات + بنك أسئلة شامل.",
    description:
      "كورس الكيمياء العضوية للثانوية العامة، بيغطي الهيدروكربونات والكحولات والأحماض والمركبات العضوية بالتفاعلات والقطع العضوية بطريقة مترابطة.",
    teacherId: "sara-ali",
    categorySlug: "chemistry",
    price: 500,
    level: "متقدم",
    studentsCount: 430,
    rating: 4.6,
    ratingCount: 88,
    totalHours: 30,
    isFeatured: false,
    gradient: "from-amber-500 to-orange-600",
    sections: [
      {
        id: "s1",
        title: "الهيدروكربونات",
        lessons: [
          { id: "l1", title: "الألكانات", type: "video", durationMinutes: 24, isFreePreview: true },
          { id: "l2", title: "الألكينات والألكاينات", type: "video", durationMinutes: 34, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "المركبات العضوية",
        lessons: [
          { id: "l3", title: "الكحولات والإيثرات", type: "video", durationMinutes: 30, isFreePreview: false },
          { id: "l4", title: "الأحماض الكربوكسيلية", type: "video", durationMinutes: 28, isFreePreview: false },
        ],
      },
    ],
  },
  {
    id: "c6",
    slug: "arabic-rhetoric-literature",
    title: "البلاغة والنصوص — اللغة العربية للثانوية العامة",
    shortDescription: "تشريح البلاغة والنصوص والقصة بأسلوب مبسط مع تدريبات على النمط الجديد.",
    description:
      "كورس اللغة العربية للثانوية العامة: البلاغة، الأدب، النصوص، النحو، والقراءة والقصة. شرح وافٍ مع نماذج امتحانات حديثة على النظام الجديد.",
    teacherId: "ahmed-mahmoud",
    categorySlug: "arabic",
    price: 300,
    level: "متوسط",
    studentsCount: 610,
    rating: 4.7,
    ratingCount: 120,
    totalHours: 24,
    isFeatured: false,
    gradient: "from-fuchsia-500 to-purple-600",
    sections: [
      {
        id: "s1",
        title: "البلاغة",
        lessons: [
          { id: "l1", title: "التشبيه والاستعارة", type: "video", durationMinutes: 25, isFreePreview: true },
          { id: "l2", title: "الكناية والمجاز المرسل", type: "video", durationMinutes: 22, isFreePreview: false },
        ],
      },
      {
        id: "s2",
        title: "النصوص",
        lessons: [
          { id: "l3", title: "نصوص العصر الجاهلي", type: "video", durationMinutes: 30, isFreePreview: false },
          { id: "l4", title: "نصوص العصر الحديث", type: "video", durationMinutes: 28, isFreePreview: false },
        ],
      },
    ],
  },
];

export function getCourseBySlug(slug: string): Course | undefined {
  return courses.find((c) => c.slug === slug);
}

export function getTeacherById(id: string): Teacher | undefined {
  return teachers.find((t) => t.id === id);
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find((c) => c.slug === slug);
}

export function getCoursesByTeacher(teacherId: string): Course[] {
  return courses.filter((c) => c.teacherId === teacherId);
}

export function formatPrice(value: number): string {
  return value === 0 ? "مجاني" : `${value.toLocaleString("ar-EG")} ج.م`;
}
