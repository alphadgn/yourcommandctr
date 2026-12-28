import { useState } from "react";
import { Mail, Lock, Car, ArrowRight, User, KeyRound } from "lucide-react";
import { Link, useNavigate } from "@/lib/router-compat";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Enums } from "@/integrations/supabase/types";
import { Switch } from "@/components/ui/switch";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

const AuthPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Enums<"app_role">>("customer");
  const [submitting, setSubmitting] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (isLogin) {
        await signIn(email, password);
        toast.success("Welcome back!");
        navigate("/");
      } else {
        await signUp(email, password, role, name);
        toast.success(
          role === "dealer"
            ? "Account created! Check your email to confirm. Dealer access starts once an administrator approves it."
            : "Account created! Check your email to confirm.",
        );
      }
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
      if (isLogin) setShowReset(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      toast.error("Please enter your email address first.");
      return;
    }
    setResetSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setResetSent(true);
      // Supabase returns success even for unknown addresses, so don't promise delivery.
      toast.success("If an account exists for that address, a reset link is on its way.");
    } catch (err: any) {
      toast.error(err.message || "Failed to send reset email");
    } finally {
      setResetSending(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-hero px-4 pb-4 pt-20">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-primary">
            <Car className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="font-heading text-3xl font-bold text-foreground">
            Auto<span className="text-gradient-primary">Hub</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isLogin ? "Welcome back" : "Create your account"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="space-y-4">
            {!isLogin && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full rounded-lg border border-border bg-secondary pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Password</label>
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

            {!isLogin && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Enums<"app_role">)}
                  className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-hidden"
                >
                  <option value="customer">Customer</option>
                  <option value="broker">Auto Broker</option>
                  <option value="dealer">Dealer / Car Lot</option>
                  <option value="title_company">Title Company</option>
                  <option value="auto_parts_new">Auto Parts Store</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {submitting ? "Loading..." : isLogin ? "Sign In" : "Create Account"} <ArrowRight className="h-4 w-4" />
            </button>

            {isLogin && showReset && (
              <div className="rounded-lg border border-border bg-secondary/50 p-3 text-center">
                {resetSent ? (
                  <p className="text-xs text-muted-foreground">
                    If an account exists for that address, a reset link is on its way.
                  </p>
                ) : (
                  <>
                    {showReset && <p className="text-xs text-muted-foreground">Trouble signing in?</p>}
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={resetSending}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline disabled:opacity-50"
                    >
                      <KeyRound className="h-3 w-3" />
                      {resetSending ? "Sending..." : "Forgot password?"}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </form>

        <div className="mt-2 flex min-h-11 items-center justify-end gap-2 pr-1 text-xs font-medium" role="group" aria-label="Sign In or Sign Up">
          <span className={isLogin ? "text-primary" : "text-muted-foreground"}>Sign In</span>
          <label className="flex min-h-11 cursor-pointer items-center px-1">
            <Switch
              aria-label="Sign Up mode"
              checked={!isLogin}
              onCheckedChange={(checked) => {
                setIsLogin(!checked);
                setShowReset(false);
                setResetSent(false);
              }}
              className="data-[state=unchecked]:bg-primary/30 motion-reduce:transition-none"
            />
          </label>
          <span className={!isLogin ? "text-primary" : "text-muted-foreground"}>Sign Up</span>
        </div>

        {!isLogin && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            By creating an account you confirm you are 18 or older and agree to the{" "}
            <Link to="/terms" className="text-primary underline">Terms of Service</Link> and{" "}
            <Link to="/privacy" className="text-primary underline">Privacy Policy</Link>.
          </p>
        )}

        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link to="/" className="text-primary hover:underline">← Back to home</Link>
        </p>
        {isLogin && (
          <p className="mt-3 flex justify-center gap-4 text-xs text-muted-foreground">
            <Link to="/terms" className="hover:underline">Terms of Service</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
          </p>
        )}
      </div>
    </div>
  );
};

export default AuthPage;
