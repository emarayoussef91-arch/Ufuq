import { connection } from "next/server";
import LoginClient from "./LoginClient";
import { sanitizeNextPath } from "@/lib/utils/safe-redirect";

type SearchParams = Promise<{ next?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { next } = await searchParams;
  return <LoginClient initialNext={sanitizeNextPath(next)} />;
}
