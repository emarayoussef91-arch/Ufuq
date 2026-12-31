import { connection } from "next/server";
import { getSession } from "@/lib/services/auth";
import { getCategories } from "@/lib/services/queries";
import CourseForm from "./CourseForm";

export default async function NewCoursePage() {
  await connection();
  const session = await getSession();
  if (!session) return null;
  const categories = await getCategories();

  return (
    <div>
      <h2 className="text-xl font-black text-uf-ink">إضافة كورس جديد</h2>
      <p className="mt-1 text-sm text-uf-ink-3">ابدأ ببيانات الكورس، وبعدين ضيف الأقسام والدروس.</p>
      <div className="mt-5">
        <CourseForm categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
      </div>
    </div>
  );
}
