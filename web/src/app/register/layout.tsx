import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `إنشاء حساب جديد | ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
