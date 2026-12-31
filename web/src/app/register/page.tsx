import { connection } from "next/server";
import RegisterClient from "./RegisterClient";
import { normalizeRegisterRole, sanitizeNextPath } from "@/lib/utils/safe-redirect";

type SearchParams = Promise<{ role?: string; next?: string }>;

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { role, next } = await searchParams;
  return (
    <RegisterClient
      initialRole={normalizeRegisterRole(role)}
      initialNext={sanitizeNextPath(next)}
    />
  );
}
