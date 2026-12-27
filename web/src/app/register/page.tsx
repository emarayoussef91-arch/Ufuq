import { connection } from "next/server";
import RegisterClient from "./RegisterClient";
import { normalizeRegisterRole, sanitizeNextPath } from "@/lib/safe-redirect";
import { isWhatsAppConfigured } from "@/lib/whatsapp";

type SearchParams = Promise<{ role?: string; next?: string }>;

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { role, next } = await searchParams;
  // الواتساب محتاج مزوّد متظبط (UltraMsg أو Meta) + مفتاح service_role لإدارة أكواد التحقق
  const whatsappReady = isWhatsAppConfigured() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return (
    <RegisterClient
      initialRole={normalizeRegisterRole(role)}
      initialNext={sanitizeNextPath(next)}
      whatsappReady={whatsappReady}
    />
  );
}
