import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

function HeaderFallback() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex shrink-0 items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand to-violet-600 text-lg font-black text-white shadow-lg shadow-indigo-500/30">
            أ
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-xl font-extrabold text-slate-900">أُفُق</span>
            <span className="text-[10px] font-semibold tracking-wide text-slate-500">منصة تعليمية</span>
          </span>
        </div>
        <div className="h-8 w-24 animate-pulse rounded-xl bg-slate-100" />
      </div>
    </header>
  );
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const siteTitle = "أُفُق | منصة تعليمية — كورسات من أفضل المدرسين";
const siteDescription =
  "أُفُق منصة تعليمية بتجمع أفضل المدرسين والطلبة: كورسات فيديو، ملفات، وتدريبات، مع متابعة تقدمك في أي وقت.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: siteTitle,
  description: siteDescription,
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: "أُفُق",
    title: siteTitle,
    description: siteDescription,
    url: "/",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "أُفُق — منصة تعليمية" }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: ["/og.png"],
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem("ufuq-theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Suspense fallback={<HeaderFallback />}>
          <Header />
        </Suspense>
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
