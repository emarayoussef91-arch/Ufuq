import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/utils/site-url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/courses",
          "/courses/",
          "/teachers",
          "/teachers/",
          "/terms",
          "/privacy",
          "/refund-policy",
        ],
        disallow: [
          "/admin",
          "/admin/",
          "/teacher",
          "/teacher/",
          "/dashboard",
          "/dashboard/",
          "/checkout",
          "/checkout/",
          "/orders",
          "/orders/",
          "/profile",
          "/profile/",
          "/learn",
          "/learn/",
          "/api/",
          "/auth/",
          "/login",
          "/register",
          "/verify-email",
          "/forgot-password",
          "/reset-password",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
