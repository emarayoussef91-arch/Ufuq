import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/services/auth";
import { getLearnData } from "@/lib/services/queries";
import CoursePlayer from "@/components/courses/CoursePlayer";

type Params = Promise<{ courseId: string }>;
type Search = Promise<{ lesson?: string }>;

export default async function LearnPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  await connection();
  const { courseId } = await params;
  const { lesson } = await searchParams;
  const session = await getSession();
  if (!session) redirect(`/login?next=/learn/${courseId}`);

  const data = await getLearnData(courseId);
  if (data.status === "notfound") notFound();
  if (data.status === "forbidden") {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="text-5xl">🔒</div>
        <h1 className="mt-4 text-2xl font-black text-uf-ink">الكورس ده مش متاح لحسابك</h1>
        <p className="mt-2 text-sm leading-7 text-uf-ink-3">
          عشان تشاهد دروس الكورس لازم تكون مشترك فيه. اشترِ الكورس وهيفتح تلقائيًا أول ما الدفع يتأكد.
        </p>
      </div>
    );
  }

  return (
    <CoursePlayer
      courseId={data.course.id}
      title={data.course.title}
      teacherName={data.teacherName}
      sections={data.sections}
      quizzes={data.quizzes}
      assignments={data.assignments}
      initialProgress={data.progress}
      initialLessonId={typeof lesson === "string" ? lesson : null}
      liveSessions={data.liveSessions}
      serverNow={new Date().toISOString()}
      canJoinAnytime={data.course.teacher_id === session.userId || session.profile.role === "admin"}
      currentUserId={session.userId}
    />
  );
}
