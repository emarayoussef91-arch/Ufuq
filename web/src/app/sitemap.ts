import type { MetadataRoute } from "next";
import { getPublishedCourses, getTeachers } from "@/lib/services/queries";
import { getSiteUrl } from "@/lib/utils/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${siteUrl}/subjects`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${siteUrl}/courses`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/teachers`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${siteUrl}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${siteUrl}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    {
      url: `${siteUrl}/refund-policy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  const [courses, teachers] = await Promise.all([getPublishedCourses(), getTeachers()]);

  const courseRoutes: MetadataRoute.Sitemap = courses
    .filter((c) => c.status === "published" && Boolean(c.slug))
    .map((c) => ({
      url: `${siteUrl}/courses/${encodeURIComponent(c.slug)}`,
      lastModified: c.updated_at
        ? new Date(c.updated_at)
        : c.published_at
          ? new Date(c.published_at)
          : now,
      changeFrequency: "weekly",
      priority: c.lessons_count > 0 ? 0.85 : 0.4,
    }));

  const teacherRoutes: MetadataRoute.Sitemap = teachers.map((t) => ({
    url: `${siteUrl}/teachers/${encodeURIComponent(t.id)}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...courseRoutes, ...teacherRoutes];
}
