import { connection } from "next/server";
import VerifyEmailClient from "./VerifyEmailClient";
import { sanitizeNextPath } from "@/lib/safe-redirect";

type SearchParams = Promise<{ target?: string; email?: string; channel?: string; next?: string }>;

export default async function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const { target, email, channel, next } = await searchParams;
  const initialTarget = (target || email || "").trim();
  const initialChannel: "email" | "whatsapp" =
    channel === "whatsapp" ? "whatsapp" : channel === "email" ? "email" : initialTarget && !initialTarget.includes("@") ? "whatsapp" : "email";

  return (
    <VerifyEmailClient
      initialTarget={initialTarget}
      initialChannel={initialChannel}
      initialNext={sanitizeNextPath(next)}
    />
  );
}
