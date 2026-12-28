import { useState } from "react";
import { useNavigate, Link } from "@/lib/router-compat";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SUPPORT_EMAIL } from "@/lib/legal";

export const DeleteAccountCard = () => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const remove = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeleting(true);
    setError("");
    const { error: failure } = await supabase.functions.invoke("delete-account", { body: { password, confirm } });
    if (failure) {
      let message = `We couldn't delete your account. Try again, or email ${SUPPORT_EMAIL}.`;
      const context = (failure as { context?: Response }).context;
      try {
        const body = await context?.json();
        if (typeof body?.error === "string") message = body.error;
      } catch { /* keep the general message */ }
      setError(message);
      setDeleting(false);
      return;
    }
    // The account is gone, so only this device's session needs clearing.
    await supabase.auth.signOut({ scope: "local" });
    toast.success("Your account was deleted.");
    navigate("/");
  };

  return (
    <div className="rounded-xl border border-destructive/30 bg-card p-6 shadow-card space-y-3 text-center">
      <h3 className="font-heading text-lg font-bold text-foreground">Delete Account</h3>
      {role === "admin" ? (
        <p className="text-sm text-muted-foreground">
          Administrator accounts can't be deleted here. Another administrator must remove your admin access first.
        </p>
      ) : !open ? (
        <>
          <p className="text-sm text-muted-foreground">Permanently delete your account and personal information.</p>
          <Button variant="destructive" onClick={() => setOpen(true)}>Delete my account</Button>
        </>
      ) : (
        <form onSubmit={remove} className="mx-auto max-w-sm space-y-3 text-left">
          <p className="text-sm text-muted-foreground">
            This cancels your subscription and removes your profile, photo, business listings, messages, reviews and bank
            connection. It can't be undone. Some bid and auction records are kept, as described in the{" "}
            <Link to="/privacy" className="text-primary underline">Privacy Policy</Link>.
          </p>
          <label className="block text-sm text-foreground">
            Your password
            <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
          </label>
          <label className="block text-sm text-foreground">
            Type DELETE to confirm
            <Input autoCapitalize="characters" autoComplete="off" required value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1" />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="submit" variant="destructive" disabled={deleting || confirm !== "DELETE" || !password}>
              {deleting ? "Deleting..." : "Permanently delete"}
            </Button>
            <Button type="button" variant="outline" disabled={deleting} onClick={() => { setOpen(false); setPassword(""); setConfirm(""); setError(""); }}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
};
