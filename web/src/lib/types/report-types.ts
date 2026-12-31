import type { CourseStatus } from "./index.ts";
import type { AssignmentReport, CourseReport, QuizReport } from "../utils/report-utils.ts";

// أنواع بيانات التقارير المشتركة بين طبقة البيانات (reports.ts) والوضع التجريبي (report-demo.ts)

export type ReportSource = "database" | "demo";

export type QuizReportMeta = {
  id: string;
  title: string;
  description: string | null;
  pass_percent: number;
  is_published: boolean;
  max_attempts: number;
  time_limit_minutes: number | null;
  created_at: string | null;
};

export type AssignmentReportMeta = {
  id: string;
  title: string;
  description: string | null;
  max_grade: number;
  is_published: boolean;
  due_at: string | null;
  created_at: string | null;
};

export type QuizReportPayload = {
  source: ReportSource;
  course: { id: string; title: string };
  quiz: QuizReportMeta;
  report: QuizReport;
  warnings: string[];
  generatedAt: string;
};

export type AssignmentReportPayload = {
  source: ReportSource;
  course: { id: string; title: string };
  assignment: AssignmentReportMeta;
  report: AssignmentReport;
  warnings: string[];
  generatedAt: string;
};

export type CourseReportQuizRef = {
  id: string;
  title: string;
  pass_percent: number;
  is_published: boolean;
};

export type CourseReportAssignmentRef = {
  id: string;
  title: string;
  max_grade: number;
  is_published: boolean;
  due_at: string | null;
};

export type CourseReportPayload = {
  source: ReportSource;
  course: { id: string; title: string; status: CourseStatus };
  quizzes: CourseReportQuizRef[];
  assignments: CourseReportAssignmentRef[];
  report: CourseReport;
  warnings: string[];
  generatedAt: string;
};

export type ReportCourseCard = {
  id: string;
  title: string;
  status: CourseStatus;
  studentsCount: number;
  quizzesCount: number;
  assignmentsCount: number;
  /** امتحانات الكورس (لينكات مباشرة لتقارير الامتحانات) */
  quizzes: Array<{ id: string; title: string; is_published: boolean }>;
  /** واجبات الكورس (لينكات مباشرة لتقارير الواجبات) */
  assignments: Array<{ id: string; title: string; is_published: boolean }>;
};

export type ReportCourseList = {
  demoMode: boolean;
  courses: ReportCourseCard[];
};
