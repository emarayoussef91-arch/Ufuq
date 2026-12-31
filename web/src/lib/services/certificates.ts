import QRCode from "qrcode";
import { createClient } from "../supabase/server.ts";
import { isSupabaseConfigured } from "../supabase/config.ts";
import type {
  CertificateDetail,
  CertificateVerification,
  MyCertificateRow,
} from "../types/index.ts";

export async function getMyCertificates(): Promise<MyCertificateRow[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_certificates");
    if (error || !Array.isArray(data)) return [];
    return data as MyCertificateRow[];
  } catch {
    return [];
  }
}

export async function getCertificateDetail(
  certificateId: string,
): Promise<CertificateDetail | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_certificate_detail", {
      p_certificate_id: certificateId,
    });
    if (error || !data) return null;
    return data as CertificateDetail;
  } catch {
    return null;
  }
}

export async function verifyCertificate(code: string): Promise<CertificateVerification> {
  if (!isSupabaseConfigured()) return { found: false };
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("verify_certificate", { p_code: code });
    if (error || !data) return { found: false };
    return data as CertificateVerification;
  } catch {
    return { found: false };
  }
}

/** يولّد QR كـ data URL (PNG) — بيرجع null لو فشل */
export async function makeQrDataUrl(text: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(text, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 260,
      color: { dark: "#1e1b4b", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}
