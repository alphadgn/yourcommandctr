import { useState, useEffect } from "react";
import { Lock, Car, ArrowRight, CheckCircle2 } from "lucide-react";
import { Link, useNavigate } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

// Read at module load: the client strips the hash once it consumes the recovery
// tokens, so an error from an expired link is gone by the time we render.
const initialHash = typeof window !== "undefined" ? window.location.hash : "";

const ResetPasswordPage = () => {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  // Accounts with two-step verification must enter a code before changing the password.
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(initialHash.replace(/^#/, ""));
    const linkError = params.get("error_description") || params.get("error");
    if (linkError) {
      toast.error(decodeURIComponent(linkError.replace(/\+/g, " ")));
      return;
    }

    // detectSessionInUrl already exchanged the tokens in the hash for a session
    // and emitted PASSWORD_RECOVERY — parsing the hash ourselves races that.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });

    // The event can fire before this component mounts. Any active session is
    // enough to call updateUser, so fall back to checking for one.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setRecoveryMode(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!recoveryMode) return;
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data }) => {
      setNeedsCode(data?.nextLevel === "aal2" && data.currentLevel !== "aal2");
    });
  }, [recoveryMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (needsCode) {
        const { data: factors, error: factorError } = await supabase.auth.mfa.listFactors();
        const factorId = factors?.totp[0]?.id;
        if (factorError || !factorId) throw factorError ?? new Error("No authenticator found.");
        const { error: codeError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
        setCode("");
        if (codeError) throw codeError;
        setNeedsCode(false);
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setSuccess(true);
      toast.success("Password updated successfully.");
      setTimeout(() => navigate("/auth"), 2000);
    } catch (err: any) {
      toast.error(err.message || "Failed to reset password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-hero p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary">
            <Car className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="font-heading text-3xl font-bold text-foreground">
            Auto<span className="text-gradient-primary">Hub</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Reset your password</p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-6 shadow-card">
          {!recoveryMode ? (
            <div className="text-center">
              <p className="text-sm text-muted-foreground">
                This page is only accessible through a password reset email link.
              </p>
              <p className="mt-4 text-xs text-muted-foreground">
                <Link to="/auth" className="text-primary hover:underline">← Back to sign in</Link>
              </p>
            </div>
          ) : success ? (
            <div className="text-center">
              <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-badge-customer" />
              <p className="text-sm font-medium text-foreground">Password updated!</p>
              <p className="mt-1 text-xs text-muted-foreground">Redirecting you to sign in...</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Confirm New Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    minLength={6}
                    className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
              </div>

              {needsCode && (
                <label className="block text-xs font-medium text-muted-foreground">Authenticator code
                  <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    className="mt-1.5 w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm tracking-widest text-foreground focus:border-primary focus:outline-hidden" />
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? "Updating..." : "Update Password"} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </form>

        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link to="/" className="text-primary hover:underline">← Back to home</Link>
        </p>
      </div>
    </div>
  );
};

export default ResetPasswordPage;
