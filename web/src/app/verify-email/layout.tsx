import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `تفعيل الحساب | ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
