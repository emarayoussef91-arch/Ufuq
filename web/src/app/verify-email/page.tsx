import { connection } from "next/server";
import VerifyEmailClient from "./VerifyEmailClient";
import { sanitizeNextPath } from "@/lib/utils/safe-redirect";
import { WHATSAPP_OTP_ENABLED } from "@/lib/utils/whatsapp-config";

type SearchParams = Promise<{ target?: string; email?: string; channel?: string; next?: string }>;

export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { target, email, channel, next } = await searchParams;
  const initialTarget = (target || email || "").trim();
  // مؤقتًا: التفعيل بالبريد الإلكتروني فقط
  const initialChannel: "email" | "whatsapp" = WHATSAPP_OTP_ENABLED
    ? channel === "whatsapp"
      ? "whatsapp"
      : channel === "email"
        ? "email"
        : initialTarget && !initialTarget.includes("@")
          ? "whatsapp"
          : "email"
    : "email";

  return (
    <VerifyEmailClient
      initialTarget={initialTarget}
      initialChannel={initialChannel}
      initialNext={sanitizeNextPath(next)}
    />
  );
}
