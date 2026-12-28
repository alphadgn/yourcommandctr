import { ReactNode, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { needsTwoStepCode } from "@/lib/twoStep";

/** Holds the app at a code prompt until a two-step account finishes signing in. */
export function TwoStepGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The password reset page asks for the code itself.
  if (path === "/reset-password" || !needsTwoStepCode(session)) return <>{children}</>;

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: listError } = await supabase.auth.mfa.listFactors();
    const factorId = data?.totp[0]?.id;
    const result = factorId ? await supabase.auth.mfa.challengeAndVerify({ factorId, code }) : null;
    setBusy(false);
    setCode("");
    if (listError || !result || result.error) setError("That code was not accepted. Wait for a new code and try again.");
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-hero p-4">
      <form onSubmit={verify} className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6 text-center shadow-card">
        <ShieldCheck className="mx-auto h-8 w-8 text-primary" />
        <h1 className="font-heading text-2xl font-bold text-foreground">Two-step verification</h1>
        <label className="block text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app
          <input required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="mx-auto mt-2 block w-40 rounded-lg border border-border bg-secondary px-3 py-2 text-center text-base tracking-widest text-foreground" />
        </label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-lg bg-gradient-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
          {busy ? "Checking…" : "Verify"}
        </button>
        <button type="button" onClick={signOut} className="text-xs font-medium text-muted-foreground hover:text-foreground">Sign out</button>
      </form>
    </div>
  );
}
