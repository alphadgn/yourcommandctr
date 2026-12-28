import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useEphemeralValue } from "@/hooks/useEphemeralValue";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { callMemberPhone, PHONE_DISPLAY_MS, PHONE_REASONS, refusalMessage, type PhoneResponse } from "@/lib/phonePrivacy";
import { formatPhoneHref, handleExternalProtocolClick } from "@/lib/contactLinks";

interface Member {
  user_id: string;
  name: string | null;
  role: Enums<"app_role">;
}

/** One member at a time. Mount it only while that member's details are open. */
export function MemberPhoneDialog({ member, businesses, viewerId, onClose }: {
  member: Member;
  /** The member's own listings with a public number. */
  businesses: { id: string; name: string; phone: string }[];
  viewerId: string;
  onClose: () => void;
}) {
  const shown = useEphemeralValue<{ label: string; text: string }>(`${viewerId}:${member.user_id}`, PHONE_DISPLAY_MS);
  const [access, setAccess] = useState<PhoneResponse | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const own = member.user_id === viewerId;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await callMemberPhone({ action: "status" });
        const factors = status.canReveal ? await supabase.auth.mfa.listFactors() : null;
        if (!active) return;
        setAccess(status);
        setFactorId(factors?.data?.totp[0]?.id ?? null);
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    })();
    return () => { active = false; };
  }, [viewerId, member.user_id]);

  useEffect(() => {
    if (!shown.until) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [shown.until]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    shown.clear();
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const showLastFour = () => run(async () => {
    const show = shown.capture();
    const result = await callMemberPhone({ action: "masked", userId: member.user_id });
    if (result.outcome === "no_number") show({ label: "Personal phone", text: "No personal number saved" });
    else if (result.outcome === "allowed") {
      show({ label: "Last four digits", text: result.lastFour ? `••• ••• ${result.lastFour}` : "Saved, but too short to show part of it" });
    } else setError(refusalMessage(result.outcome));
  });

  const reveal = (event: React.FormEvent) => {
    event.preventDefault();
    if (!factorId) return;
    const entered = code;
    setCode("");
    void run(async () => {
      // Taken before the request: leaving the screen while it runs discards the reply.
      const show = shown.capture();
      const { error: codeError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: entered });
      // A rejected code is still reported, so the attempt is logged.
      const result = await callMemberPhone({ action: "reveal", userId: member.user_id, reason, stepUpFailed: Boolean(codeError) });
      if (result.outcome === "no_number") show({ label: "Personal phone", text: "No personal number saved" });
      else if (result.outcome === "allowed" && result.phone) show({ label: "Full number", text: result.phone });
      else setError(refusalMessage(result.outcome));
    });
  };

  const secondsLeft = shown.until ? Math.max(0, Math.ceil((shown.until - now) / 1000)) : 0;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-card">
        <DialogHeader>
          <DialogTitle>{member.name || "Unnamed"}</DialogTitle>
          <DialogDescription>
            {own ? "This is your account." : "Personal phone numbers are private. Every view is logged."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2">
          <RoleBadge role={member.role} />
          <span className="text-xs text-muted-foreground">{member.user_id.slice(0, 8)}…</span>
        </div>

        {own ? (
          <p className="text-center text-sm text-muted-foreground">Your own number is on your Profile page.</p>
        ) : (
          <div className="space-y-4">
            {businesses.length > 0 && (
              <ul className="divide-y divide-border rounded-lg border border-border text-center">
                {businesses.map((business) => (
                  <li key={business.id} className="p-3">
                    <p className="text-xs text-muted-foreground">Business phone · {business.name}</p>
                    <a
                      href={formatPhoneHref(business.phone)}
                      onClick={(event) => handleExternalProtocolClick(event, formatPhoneHref(business.phone))}
                      className="text-lg font-semibold text-primary hover:underline"
                    >
                      {business.phone}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="rounded-lg border border-border bg-secondary p-3 text-center" aria-live="polite">
              {shown.value ? (
                <>
                  <p className="text-xs text-muted-foreground">{shown.value.label}</p>
                  <p className="text-lg font-semibold text-foreground break-all">{shown.value.text}</p>
                  <p className="text-[11px] text-muted-foreground">Hides in {secondsLeft}s</p>
                  <button type="button" onClick={shown.clear} className="mt-1 text-xs font-medium text-primary hover:underline">Hide now</button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">Personal phone hidden</p>
                  <button type="button" onClick={showLastFour} disabled={busy} className="mt-2 rounded-lg border border-primary/40 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50">
                    Show last 4 digits
                  </button>
                </>
              )}
            </div>

            {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}

            {access?.canReveal && !factorId && (
              <p className="text-center text-sm text-muted-foreground">Set up two-step verification on your Profile page to view a full number.</p>
            )}
            {access?.canReveal && factorId && (
              <form onSubmit={reveal} className="space-y-3 border-t border-border pt-4">
                <label className="block text-sm">Reason
                  <select required value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 text-foreground">
                    <option value="">Choose a reason</option>
                    {PHONE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </label>
                <label className="block text-sm">Authenticator code
                  <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    className="mt-1 w-full rounded-lg border border-border bg-secondary px-3 py-2 tracking-widest text-foreground" />
                </label>
                <button type="submit" disabled={busy} className="w-full rounded-lg bg-gradient-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {busy ? "Checking…" : "Show full number"}
                </button>
              </form>
            )}
            {access && !access.canReveal && (
              <p className="text-center text-xs text-muted-foreground">
                {access.founderConfigured ? "Only the founder can view a full number." : refusalMessage("denied_founder_unconfigured")}
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
