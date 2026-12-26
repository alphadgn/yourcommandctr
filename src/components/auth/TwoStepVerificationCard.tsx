import { useEffect, useState } from "react";
import { ShieldCheck, Copy } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

/** Authenticator-app setup for administrators, plus the account id used to name the founder. */
export function TwoStepVerificationCard({ userId }: { userId: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setSetup(null);
    setEnabled(null);
    supabase.auth.mfa.listFactors().then(({ data }) => {
      if (active && data) setEnabled(data.totp.length > 0);
    });
    return () => { active = false; };
  }, [userId]);

  const start = async () => {
    setBusy(true);
    setError(null);
    // An abandoned attempt would block a new one.
    const { data: existing } = await supabase.auth.mfa.listFactors();
    for (const factor of existing?.all ?? []) {
      if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator app" });
    setBusy(false);
    if (error) { setError(error.message); return; }
    setSetup({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  };

  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!setup) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.factorId, code });
    setBusy(false);
    setCode("");
    if (error) { setError(error.message); return; }
    setSetup(null);
    setEnabled(true);
    toast.success("Two-step verification is on");
  };

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(userId);
      toast.success("Account ID copied");
    } catch {
      toast.error("Copy failed. Select the ID and copy it.");
    }
  };

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-card space-y-3 text-center">
      <div className="flex items-center justify-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <h3 className="font-heading text-lg font-bold text-foreground">Two-step verification</h3>
      </div>
      <p className="text-xs text-muted-foreground">
        {enabled ? "On. Codes come from your authenticator app." : "Required for the founder before viewing a member's full phone number."}
      </p>

      {enabled === false && !setup && (
        <button onClick={start} disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
          Set up authenticator app
        </button>
      )}

      {setup && (
        <form onSubmit={confirm} className="space-y-3">
          <p className="text-sm text-foreground">Scan with your authenticator app. Scan it on a second device too as a backup.</p>
          <img src={setup.qr} alt="Authenticator setup QR code" className="mx-auto h-44 w-44 rounded-lg bg-white p-2" />
          <p className="text-xs text-muted-foreground">Or enter this key: <span className="select-all break-all font-mono text-foreground">{setup.secret}</span></p>
          <label className="block text-sm">6-digit code
            <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="mx-auto mt-1 block w-40 rounded-lg border border-border bg-secondary px-3 py-2 text-center tracking-widest text-foreground" />
          </label>
          <button type="submit" disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">Turn on</button>
        </form>
      )}

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="border-t border-border pt-3">
        <p className="text-xs text-muted-foreground">Your account ID</p>
        <p className="select-all break-all font-mono text-xs text-foreground">{userId}</p>
        <button onClick={copyId} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Copy className="h-3 w-3" /> Copy account ID
        </button>
      </div>
    </div>
  );
}
