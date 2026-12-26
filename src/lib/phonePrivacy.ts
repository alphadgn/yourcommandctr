import { supabase } from "@/integrations/supabase/client";

/** Values must match the list the database accepts. */
export const PHONE_REASONS = [
  { value: "account_support", label: "Account support request" },
  { value: "account_security", label: "Account security check" },
  { value: "auction_transaction", label: "Auction or sale follow-up" },
  { value: "legal_compliance", label: "Legal or compliance request" },
] as const;

/** How long a number or its last digits stay on screen. */
export const PHONE_DISPLAY_MS = 30_000;

export interface PhoneResponse {
  outcome?: string;
  phone?: string;
  lastFour?: string | null;
  canReveal?: boolean;
  founderConfigured?: boolean;
}

const REFUSALS: Record<string, string> = {
  denied_not_admin: "Only an active administrator can view this.",
  denied_own_account: "Your own number is on your Profile page.",
  denied_founder_unconfigured: "Full numbers are locked until the founder account is set up.",
  denied_not_founder: "Only the founder can view a full number.",
  denied_invalid_reason: "Choose a reason first.",
  denied_mfa_failed: "That code was not accepted. Wait for a new code and try again.",
  denied_mfa_required: "A code from your authenticator app is required.",
  denied_mfa_stale: "That code is too old. Enter a new one.",
  denied_mfa_reused: "Each view needs a new code. Wait for the next one.",
  denied_no_target: "That account no longer exists.",
};

export const refusalMessage = (outcome?: string) => REFUSALS[outcome ?? ""] ?? "Nothing was shown. Try again.";

/** Refusals come back as an outcome; anything else throws. Nothing is cached. */
export async function callMemberPhone(body: Record<string, unknown>): Promise<PhoneResponse> {
  const { data, error } = await supabase.functions.invoke("member-phone", { body });
  if (!error) return data as PhoneResponse;
  const response = (error as { context?: Response }).context;
  const detail = response ? await response.json().catch(() => null) : null;
  if (detail?.outcome) return detail as PhoneResponse;
  throw new Error("Phone access is unavailable. Nothing was shown.");
}
