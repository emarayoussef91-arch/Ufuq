import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  experimental: {
    serverActions: {
      // رفع الإيصالات وصور الكورسات وملفات PDF من خلال Server Actions
      bodySizeLimit: "25mb",
    },
    // تنقّل أسرع: إعادة استخدام صفحات Next المخزّنة مؤقتًا أثناء التنقل بين الصفحات
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
