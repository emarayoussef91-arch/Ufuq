"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createCourseAction,
  updateCourseAction,
  uploadTeacherPhotoAction,
  uploadThumbnailAction,
} from "@/app/teacher/actions";
import type { Course } from "@/lib/types";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

function validateClientImage(file: File, label: string): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `${label} لازم تكون صورة فقط (JPG / PNG / WebP)`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `حجم ${label} أكبر من 3 ميجا`;
  }
  return null;
}

type Category = { id: number; name: string };

type Props = { categories: Category[]; course?: Course };

export default function CourseForm({ categories, course }: Props) {
  const router = useRouter();
  const editing = Boolean(course);
  const [title, setTitle] = useState(course?.title ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [price, setPrice] = useState(String(course?.price ?? ""));
  const [categoryId, setCategoryId] = useState(
    course?.category_id ? String(course.category_id) : "",
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(course?.thumbnail_url ?? "");
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [teacherAvatarUrl, setTeacherAvatarUrl] = useState(course?.teacher_avatar_url ?? "");
  const [teacherPhotoFile, setTeacherPhotoFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    const categoryValue = categoryId;

    if (thumbFile) {
      const err = validateClientImage(thumbFile, "صورة الكورس");
      if (err) {
        setError(err);
        return;
      }
    }
    if (teacherPhotoFile) {
      const err = validateClientImage(teacherPhotoFile, "صورة المدرس");
      if (err) {
        setError(err);
        return;
      }
    }

    startTransition(async () => {
      let finalThumb = thumbnailUrl.trim();
      if (thumbFile) {
        setUploading(true);
        const ufd = new FormData();
        ufd.set("file", thumbFile);
        const up = await uploadThumbnailAction(ufd);
        setUploading(false);
        if (!up.ok || !up.url) {
          setError(up.error ?? "تعذر رفع صورة الكورس");
          return;
        }
        finalThumb = up.url;
        setThumbnailUrl(up.url);
        setThumbFile(null);
      }

      let finalTeacherPhoto = teacherAvatarUrl.trim();
      if (teacherPhotoFile) {
        setUploading(true);
        const pfd = new FormData();
        pfd.set("file", teacherPhotoFile);
        const up = await uploadTeacherPhotoAction(pfd);
        setUploading(false);
        if (!up.ok || !up.url) {
          setError(up.error ?? "تعذر رفع صورة المدرس");
          return;
        }
        finalTeacherPhoto = up.url;
        setTeacherAvatarUrl(up.url);
        setTeacherPhotoFile(null);
      }

      const fd = new FormData();
      fd.set("title", title);
      fd.set("description", description);
      fd.set("price", price || "0");
      fd.set("categoryId", categoryValue);
      fd.set("thumbnailUrl", finalThumb);
      fd.set("teacherAvatarUrl", finalTeacherPhoto);
      if (course) fd.set("courseId", course.id);

      const res = editing ? await updateCourseAction(fd) : await createCourseAction(fd);
      if (!res.ok) {
        setError(res.error ?? "حصل خطأ");
        return;
      }
      if (editing) {
        setSaved(true);
        router.refresh();
      } else if (res.id) {
        router.push(`/teacher/courses/${res.id}`);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={submit} className="rounded-uf-xl border border-uf-border bg-uf-surface p-6">
      <h2 className="text-lg font-black text-uf-ink">
        {editing ? "بيانات الكورس" : "بيانات الكورس الجديد"}
      </h2>
      <p className="mt-1 text-xs font-semibold text-uf-ink-3">
        {editing
          ? "أي تعديل في بيانات الكورس هنا بيظهر للطلبة المشتركين على طول — حتى لو الكورس منشور."
          : "الكورس بيتحفظ كمسودة الأول — بعد ما تضيف الأقسام والدروس ابعتُه للمراجعة عشان يتنشر."}
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">عنوان الكورس *</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: الرياضيات الشاملة — الصف الثالث الثانوي"
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink outline-none transition focus:border-uf-brand focus:bg-uf-surface focus:ring-4 focus:ring-uf-brand/20"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">وصف الكورس</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="اشرح فيه الكورس بيغطي إيه، ولمين مناسب، وإيه اللي الطالب هيستفيده."
            className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm leading-7 text-uf-ink outline-none transition focus:border-uf-brand focus:bg-uf-surface focus:ring-4 focus:ring-uf-brand/20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">السعر (ج.م) *</label>
            <input
              type="number"
              min={0}
              step="1"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="0"
              dir="ltr"
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink outline-none transition focus:border-uf-brand focus:bg-uf-surface focus:ring-4 focus:ring-uf-brand/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">المواد / التصنيف</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-uf-border bg-uf-surface-muted px-4 py-3 text-sm text-uf-ink outline-none transition focus:border-uf-brand focus:bg-uf-surface focus:ring-4 focus:ring-uf-brand/20"
            >
              <option value="">بدون تصنيف</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">
            صورة الكورس (اختياري)
          </label>
          <div className="flex flex-wrap items-start gap-4 rounded-uf-xl border border-dashed border-uf-border bg-uf-surface-muted p-4">
            {thumbnailUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailUrl}
                alt="صورة الكورس"
                className="h-24 w-40 shrink-0 rounded-xl border border-uf-border bg-uf-surface object-cover"
              />
            )}
            <div className="min-w-[220px] flex-1 space-y-2.5">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  if (f) {
                    const err = validateClientImage(f, "صورة الكورس");
                    if (err) {
                      setError(err);
                      e.target.value = "";
                      return;
                    }
                    setError("");
                    setThumbFile(f);
                    setThumbnailUrl(URL.createObjectURL(f));
                  } else {
                    setThumbFile(null);
                  }
                }}
                className="block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface text-xs font-semibold text-uf-ink-3 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-uf-brand-soft file:px-4 file:py-3 file:text-xs file:font-extrabold file:text-uf-brand-ink hover:file:bg-uf-brand-soft"
              />
              <p className="text-[11px] font-semibold text-uf-ink-3">
                JPG / PNG / WebP — أقصى حجم 3 ميجا. الصورة هتترفع لما تضغط حفظ.
              </p>
              <input
                value={thumbnailUrl.startsWith("blob:") ? "" : thumbnailUrl}
                onChange={(e) => {
                  setThumbFile(null);
                  setThumbnailUrl(e.target.value);
                }}
                placeholder="أو الصق رابط صورة https://..."
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-xs text-uf-ink-2 outline-none focus:border-uf-brand"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-bold text-uf-ink-2">
            صورة المدرس على الكورس (اختياري)
          </label>
          <div className="flex flex-wrap items-start gap-4 rounded-uf-xl border border-dashed border-uf-border bg-uf-surface-muted p-4">
            {teacherAvatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={teacherAvatarUrl}
                alt="صورة المدرس"
                className="h-20 w-20 shrink-0 rounded-uf-xl border border-uf-border bg-uf-surface object-cover"
              />
            )}
            <div className="min-w-[220px] flex-1 space-y-2.5">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  if (f) {
                    const err = validateClientImage(f, "صورة المدرس");
                    if (err) {
                      setError(err);
                      e.target.value = "";
                      return;
                    }
                    setError("");
                    setTeacherPhotoFile(f);
                    setTeacherAvatarUrl(URL.createObjectURL(f));
                  } else {
                    setTeacherPhotoFile(null);
                  }
                }}
                className="block w-full cursor-pointer rounded-xl border border-uf-border bg-uf-surface text-xs font-semibold text-uf-ink-3 file:ml-0 file:mr-3 file:cursor-pointer file:rounded-l-xl file:border-0 file:bg-uf-brand-soft file:px-4 file:py-3 file:text-xs file:font-extrabold file:text-uf-brand-ink hover:file:bg-uf-brand-soft"
              />
              <p className="text-[11px] font-semibold text-uf-ink-3">
                JPG / PNG / WebP — أقصى حجم 3 ميجا (صور فقط). بتظهر على كارت الكورس وصفحة الكورس
                ودليل المدرسين.
              </p>
              <input
                value={teacherAvatarUrl.startsWith("blob:") ? "" : teacherAvatarUrl}
                onChange={(e) => {
                  setTeacherPhotoFile(null);
                  setTeacherAvatarUrl(e.target.value);
                }}
                placeholder="أو الصق رابط صورة https://..."
                dir="ltr"
                className="w-full rounded-xl border border-uf-border bg-uf-surface px-3 py-2.5 text-xs text-uf-ink-2 outline-none focus:border-uf-brand"
              />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-xl bg-uf-danger-soft px-4 py-2.5 text-sm font-semibold text-uf-danger">
          {error}
        </p>
      )}
      {saved && (
        <p className="mt-4 rounded-xl bg-uf-teal-soft px-4 py-2.5 text-sm font-semibold text-uf-teal-ink">
          تم حفظ التعديلات ✅
        </p>
      )}

      <button
        type="submit"
        disabled={pending || uploading}
        className="btn-primary mt-5 rounded-xl px-6 py-3 text-sm font-extrabold disabled:opacity-60"
      >
        {uploading
          ? "جاري رفع الصورة..."
          : pending
            ? "جاري الحفظ..."
            : editing
              ? "حفظ التعديلات"
              : "إنشاء الكورس والمتابعة"}
      </button>
    </form>
  );
}
