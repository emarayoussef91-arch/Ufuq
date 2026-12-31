import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/utils/site-url";

export const metadata: Metadata = {
  title: `نسيت كلمة المرور | ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
