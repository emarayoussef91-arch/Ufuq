export type Role = "student" | "teacher" | "admin";
export type CourseStatus = "draft" | "pending_review" | "published" | "rejected" | "archived";
export type LessonType = "video" | "pdf" | "text";
export type OrderStatus = "pending" | "paid" | "rejected" | "refunded";
export type PaymentMethod = "vodafone_cash" | "instapay" | "bank_transfer" | "paymob" | "manual";
export type PayoutStatus = "pending" | "paid";

export type Profile = {
  id: string;
  tenant_id?: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  guardian_phone?: string | null;
  role: Role;
  avatar_url: string | null;
  created_at?: string;
};

export type TeacherProfile = {
  id: string;
  bio: string | null;
  subject: string | null;
  experience_years: number | null;
  commission_rate: number;
  payout_method: string | null;
  payout_details: string | null;
  is_approved: boolean;
};

export type Category = {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
  sort_order?: number;
};

export type Course = {
  id: string;
  teacher_id: string;
  category_id: number | null;
  title: string;
  slug: string;
  description: string | null;
  thumbnail_url: string | null;
  teacher_avatar_url?: string | null;
  price: number;
  status: CourseStatus;
  rejection_reason: string | null;
  commission_rate: number | null;
  created_at: string;
  updated_at?: string;
  published_at: string | null;
};

export type LessonOutline = {
  id: string;
  course_id: string;
  section_id: string;
  title: string;
  type: LessonType;
  duration_seconds: number | null;
  is_free_preview: boolean;
  position: number;
};

export type Lesson = LessonOutline & {
  video_url: string | null;
  content_url: string | null;
  text_content: string | null;
};

export type Section = {
  id: string;
  course_id: string;
  title: string;
  position: number;
};

export type SectionWithLessons = Section & { lessons: LessonOutline[] };

export type CourseTeacher = {
  id: string;
  full_name: string;
  avatar_url?: string | null;
  subject?: string | null;
  bio?: string | null;
  experience_years?: number | null;
};

export type CourseCardData = Course & {
  teacher: CourseTeacher | null;
  category: Category | null;
  lessons_count: number;
  total_minutes: number;
};

export type CourseDetail = Course & {
  teacher: CourseTeacher | null;
  category: Category | null;
  sections: SectionWithLessons[];
  lessons_count: number;
  total_minutes: number;
};

export type Order = {
  id: string;
  student_id: string;
  course_id: string;
  coupon_code: string | null;
  amount: number;
  commission_rate: number;
  platform_fee: number;
  teacher_share: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_reference: string | null;
  receipt_url: string | null;
  notes: string | null;
  rejection_reason?: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at?: string;
};

export type OrderWithCourse = Order & {
  course: { id: string; title: string; slug: string; thumbnail_url: string | null } | null;
  student?: { id: string; full_name: string; email: string | null; phone: string | null } | null;
};

export type Enrollment = {
  id: string;
  student_id: string;
  course_id: string;
  order_id: string | null;
  created_at: string;
};

export type EnrollmentWithCourse = Enrollment & {
  course: Pick<
    Course,
    | "id"
    | "title"
    | "slug"
    | "thumbnail_url"
    | "category_id"
    | "teacher_id"
    | "price"
    | "published_at"
  > | null;
};

export type TeacherEarnings = {
  teacher_id: string;
  total_earned: number;
  paid_orders: number;
  total_paid_out: number;
  balance: number;
};

export type Payout = {
  id: string;
  teacher_id: string;
  amount: number;
  method: string | null;
  reference: string | null;
  note: string | null;
  status: PayoutStatus;
  created_at: string;
  paid_at: string | null;
};

export type Coupon = {
  id: number;
  code: string;
  course_id: string | null;
  discount_percent: number;
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
};

// ---------- الامتحانات / الكويزات ----------

export type Quiz = {
  id: string;
  course_id: string;
  lesson_id: string | null;
  title: string;
  description: string | null;
  pass_percent: number;
  time_limit_minutes: number | null;
  max_attempts: number;
  show_answers: boolean;
  is_published: boolean;
  position: number;
  created_at: string;
  updated_at?: string;
};

export type QuestionType = "mcq" | "essay" | "true_false";

export type QuizQuestion = {
  id: string;
  quiz_id: string;
  question_text: string;
  question_type: QuestionType;
  options: string[];
  correct_option: number;
  points: number;
  position: number;
  created_at?: string;
};

export type TeacherQuizRow = Quiz & {
  questions_count: number;
  attempts_count: number;
  pass_count: number;
};

export type QuizAttempt = {
  id: string;
  quiz_id: string;
  student_id: string;
  /** إجابات الاختيار من متعدد: رقم الاختيار — وإجابات المقالي: نص الإجابة */
  answers?: Record<string, number | string>;
  /** مسارات ملفات الإجابات المقالية: question_id → storage path */
  answer_files?: Record<string, string>;
  /** درجات الأسئلة المقالية بعد تصحيح المدرس: question_id → الدرجة */
  essay_scores?: Record<string, number>;
  results_released: boolean;
  released_at?: string | null;
  score: number;
  max_score: number;
  percent: number;
  passed: boolean;
  created_at: string;
  started_at?: string | null;
  submitted_at?: string | null;
  expires_at?: string | null;
  attempt_number?: number;
};

export type CourseQuizSummary = {
  id: string;
  title: string;
  description: string | null;
  pass_percent: number;
  time_limit_minutes: number | null;
  questions_count: number;
  attempts_count: number;
  pending_review?: boolean;
  in_progress?: boolean;
  best_percent: number | null;
  passed: boolean;
  max_attempts?: number;
  attempts_left?: number;
};

export type StudentQuizQuestion = {
  id: string;
  question_text: string;
  question_type: QuestionType;
  options: string[];
  points: number;
  position: number;
};

export type StudentQuiz = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  pass_percent: number;
  time_limit_minutes: number | null;
  max_attempts: number;
  show_answers: boolean;
  questions: StudentQuizQuestion[];
};

export type QuizReviewItem = {
  question_id: string;
  question_type?: QuestionType;
  selected_option: number | null;
  correct_option: number | null;
  is_correct: boolean;
  earned_points?: number;
  points: number;
  text_answer?: string | null;
  file_path?: string | null;
  file_url?: string | null;
};

export type QuizResult = {
  attempt_id: string;
  quiz_id: string;
  attempt_number?: number;
  score: number;
  max_score: number;
  percent: number;
  passed: boolean;
  correct_count: number;
  total_questions: number;
  show_answers?: boolean;
  review: QuizReviewItem[];
};

export type MyQuizAttempt =
  | {
      status: "pending";
      attempt_id: string;
      attempt_number?: number;
      submitted_at?: string;
    }
  | {
      status: "released";
      attempt_id: string;
      attempt_number?: number;
      submitted_at?: string;
      released_at?: string | null;
      show_answers?: boolean;
      result: QuizResult;
    };

export type QuizHistoryItem = {
  attempt_id: string;
  attempt_number: number;
  submitted_at: string | null;
  released: boolean;
  score: number | null;
  max_score: number | null;
  percent: number | null;
  passed: boolean | null;
};

export type ActiveQuizAttempt = {
  attempt_id: string;
  attempt_number: number;
  max_attempts: number;
  started_at: string;
  expires_at: string | null;
  remaining_seconds: number | null;
  answers: Record<string, number | string>;
  answer_files: Record<string, string>;
};

// ---------- البث المباشر (جلسات Zoom) ----------

/** البيانات العامة لأي جلسة بث — الطالب المشترك يقدر يشوفها */
export type LiveSessionPublic = {
  id: string;
  course_id: string;
  title: string;
  start_at: string;
  end_at: string;
};

/** بيانات الجلسة كاملة مع رابط الزوم — للمدرس صاحب الكورس/الإدارة فقط */
export type LiveSession = LiveSessionPublic & {
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
  zoom_link?: string | null;
  passcode?: string | null;
};

// ---------- الواجبات / التاسكات ----------

/** واجب/تاسك بيضيفه المدرس جوه الكورس */
export type Assignment = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  /** رابط خارجي أو مسار ملف جوه bucket خاص (course-files) */
  attachment_url: string | null;
  due_at: string | null;
  max_grade: number;
  is_published: boolean;
  position: number;
  created_at: string;
  updated_at?: string;
};

/** تسليم الطالب + تصحيح المدرس (درجة + تقييم) */
export type AssignmentSubmission = {
  id: string;
  assignment_id: string;
  student_id: string;
  answer_text: string | null;
  /** مسار ملف الإجابة جوه bucket خاص (assignment-files) */
  file_url: string | null;
  submitted_at: string;
  updated_at?: string;
  grade: number | null;
  feedback: string | null;
  reviewed_at: string | null;
  reviewed_by?: string | null;
};

export type TeacherAssignmentRow = Assignment & {
  submissions_count: number;
  reviewed_count: number;
};

export type CourseAssignmentSummary = {
  id: string;
  title: string;
  due_at: string | null;
  max_grade: number;
  /** none = لسه مسلّمش، pending = سلّم ومستني تصحيح المدرس، reviewed = المدرس صححه وظهرت الدرجة */
  submission_status: "none" | "pending" | "reviewed";
  grade: number | null;
  feedback: string | null;
  submitted_at: string | null;
};

export type StudentAssignment = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  max_grade: number;
  created_at: string;
};

// ---------- الشهادات ----------

export type CertificateEligibility = {
  eligible: boolean;
  reason: string | null;
  percent?: number;
  completed_lessons?: number;
  total_lessons?: number;
  required_lessons?: number;
  required_percent?: number;
  exams_required?: boolean;
  passed_exams?: number;
  published_exams?: number;
};

export type CertificateRecord = {
  id: string;
  certificate_number: string;
  verification_code: string;
  issued_at: string;
  language: "ar" | "en";
  revoked_at: string | null;
  revoke_reason: string | null;
};

export type MyCertificateRow = {
  course_id: string;
  course_title: string;
  course_slug: string | null;
  teacher_name: string | null;
  enrolled_at: string;
  eligibility: CertificateEligibility;
  certificate: CertificateRecord | null;
};

export type CertificateDetail = {
  id: string;
  certificate_number: string;
  verification_code: string;
  issued_at: string;
  language: "ar" | "en";
  revoked_at: string | null;
  revoke_reason: string | null;
  student_name: string;
  course_title: string;
  course_slug: string | null;
  teacher_name: string;
};

export type CertificateVerification = {
  found: boolean;
  valid?: boolean;
  certificate_number?: string;
  student_name?: string;
  course_title?: string;
  teacher_name?: string | null;
  issued_at?: string;
  revoked_at?: string | null;
  status?: "valid" | "revoked";
};

// ---------- الإشعارات ----------

export type NotificationType =
  | "new_lesson"
  | "new_quiz"
  | "exam_result"
  | "certificate"
  | "order_paid"
  | "new_enrollment"
  | "payout_paid"
  | "admin_announcement"
  | "new_assignment"
  | "assignment_submission"
  | "assignment_grade"
  | "general";

export type AppNotification = {
  id: string;
  user_id: string;
  type: NotificationType | string;
  title: string;
  body: string | null;
  link: string | null;
  dedupe_key: string;
  read_at: string | null;
  created_at: string;
};

// ---------- أرباح المدرس ----------

export type TeacherSaleRow = {
  id: string;
  course_id: string;
  course_title: string;
  amount: number;
  platform_fee: number;
  teacher_share: number;
  payment_method: string;
  created_at: string;
};

export type TeacherCourseEarnings = {
  course_id: string;
  title: string;
  sales_count: number;
  total_sales: number;
  commission: number;
  net: number;
};

export type TeacherMonthlyEarnings = {
  month: string;
  label: string;
  sales: number;
  commission: number;
  net: number;
  orders: number;
};

export type TeacherEarningsSummary = {
  total_sales: number;
  total_commission: number;
  net_earnings: number;
  paid_payouts: number;
  pending_payouts: number;
  available_balance: number;
  paid_orders_count: number;
};

export type TeacherEarningsData = {
  summary: TeacherEarningsSummary;
  sales: TeacherSaleRow[];
  by_course: TeacherCourseEarnings[];
  monthly: TeacherMonthlyEarnings[];
  payouts: Payout[];
  filters: { from: string; to: string; course: string };
  course_options: Array<{ id: string; title: string }>;
  range_error: string | null;
};
