import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import UfuqLogo from "@/components/layout/UfuqLogo";
import VisitTracker from "@/components/shared/VisitTracker";
import {
  DEFAULT_OG_IMAGE,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  absoluteUrl,
  getSiteUrlObject,
} from "@/lib/utils/site-url";

function HeaderFallback() {
  return (
    <header
      className="sticky top-0 z-50 border-b border-uf-border/80 bg-uf-surface/85 backdrop-blur-xl"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className="h-11 w-11 shrink-0 rounded-xl bg-uf-surface-muted md:hidden"
          />
          <UfuqLogo size="sm" />
          <span className="flex flex-col leading-none">
            <span className="text-lg font-extrabold text-uf-ink sm:text-xl">أُفُق</span>
            <span className="mt-0.5 hidden text-[10.5px] font-semibold text-uf-ink-3 sm:block">
              منصة تعليمية
            </span>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-10 w-10 animate-pulse rounded-xl bg-uf-surface-muted" />
          <div className="h-10 w-16 animate-pulse rounded-xl bg-uf-surface-muted sm:w-24" />
        </div>
      </div>
    </header>
  );
}

const fullTitle = `${SITE_NAME} | ${SITE_TAGLINE}`;
const ogImageUrl = absoluteUrl(DEFAULT_OG_IMAGE);

export const metadata: Metadata = {
  metadataBase: getSiteUrlObject(),
  title: fullTitle,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: SITE_NAME,
    title: fullTitle,
    description: SITE_DESCRIPTION,
    url: absoluteUrl("/"),
    images: [{ url: ogImageUrl, width: 1200, height: 630, alt: "أُفُق — منصة تعليمية" }],
  },
  twitter: {
    card: "summary_large_image",
    title: fullTitle,
    description: SITE_DESCRIPTION,
    images: [ogImageUrl],
  },
};

// Runs before first paint to avoid a light/dark flash. Uses the saved
// preference, falling back to the OS colour scheme on the first visit.
const themeInitScript = `(function(){try{var k="ufuq-theme",s=localStorage.getItem(k),d=s==="dark"||(s!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* App Router root layout loads Cairo once for the whole app (not per page). */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <VisitTracker />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:right-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2.5 focus:text-sm focus:font-extrabold focus:text-white focus:shadow-xl"
        >
          تخطّى إلى المحتوى الرئيسي
        </a>
        <Suspense fallback={<HeaderFallback />}>
          <Header />
        </Suspense>
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
