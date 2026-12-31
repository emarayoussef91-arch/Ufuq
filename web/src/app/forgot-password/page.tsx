import { connection } from "next/server";
import ForgotPasswordClient from "./ForgotPasswordClient";
import { sanitizeNextPath } from "@/lib/utils/safe-redirect";

type SearchParams = Promise<{ next?: string }>;

export default async function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { next } = await searchParams;
  return <ForgotPasswordClient initialNext={sanitizeNextPath(next)} />;
}
