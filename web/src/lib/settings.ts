import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type PaymentSettings = {
  wallet_number: string;
  wallet_name: string;
  instapay_address: string;
  instapay_name: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_iban: string;
};

export const emptyPaymentSettings: PaymentSettings = {
  wallet_number: "",
  wallet_name: "",
  instapay_address: "",
  instapay_name: "",
  bank_name: "",
  bank_account_name: "",
  bank_account_number: "",
  bank_iban: "",
};

function clean(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** قراءة بيانات الدفع اليدوي من جدول site_settings (بترجع قيم فاضية لو الجدول لسه مش متفعّل) */
export async function getPaymentSettings(): Promise<PaymentSettings> {
  if (!isSupabaseConfigured()) return emptyPaymentSettings;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select(
        "wallet_number, wallet_name, instapay_address, instapay_name, bank_name, bank_account_name, bank_account_number, bank_iban",
      )
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return emptyPaymentSettings;
    const row = data as Record<string, unknown>;
    return {
      wallet_number: clean(row.wallet_number),
      wallet_name: clean(row.wallet_name),
      instapay_address: clean(row.instapay_address),
      instapay_name: clean(row.instapay_name),
      bank_name: clean(row.bank_name),
      bank_account_name: clean(row.bank_account_name),
      bank_account_number: clean(row.bank_account_number),
      bank_iban: clean(row.bank_iban),
    };
  } catch {
    return emptyPaymentSettings;
  }
}
