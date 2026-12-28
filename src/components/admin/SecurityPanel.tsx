import { useState } from "react";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type ScanRow = Database["public"]["Functions"]["admin_security_scan"]["Returns"][number];

const CHECKS: Record<string, { title: string; problem: string; fix: string; listItems: boolean }> = {
  table_access_rules: {
    title: "Access rules on stored data",
    problem: "Some stored data has no access rules.",
    fix: "Ask Lovable to add access rules to the listed items.",
    listItems: true,
  },
  open_writes: {
    title: "No open editing rules",
    problem: "Some rules let anyone add or change records.",
    fix: "Ask Lovable to restrict the listed rules.",
    listItems: true,
  },
  visitor_actions: {
    title: "Protected actions closed to visitors",
    problem: "Signed-out visitors can run protected actions.",
    fix: "Ask Lovable to close the listed actions to visitors.",
    listItems: true,
  },
  phone_privacy: {
    title: "Personal phone numbers locked",
    problem: "Administrators can still read personal numbers directly, skipping the logged view.",
    fix: "After you publish, ask Lovable to apply the phone privacy lock.",
    listItems: false,
  },
  admin_two_step: {
    title: "Two-step verification for administrators",
    problem: "Some administrators sign in without it.",
    fix: "Each listed administrator turns it on from their Profile page.",
    listItems: true,
  },
};

export function SecurityPanel() {
  const [rows, setRows] = useState<ScanRow[] | null>(null);
  const [ranAt, setRanAt] = useState<Date | null>(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);

  const runScan = async () => {
    setRunning(true);
    setFailed(false);
    const { data, error } = await supabase.rpc("admin_security_scan");
    setRunning(false);
    if (error) {
      // Old results must not pass for the outcome of this scan.
      setRows(null);
      setFailed(true);
      return;
    }
    setRows(data);
    setRanAt(new Date());
  };

  const passed = rows?.filter((row) => row.passed).length ?? 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-bold text-foreground">Security Scanner</h3>
          <p className="text-xs text-muted-foreground">{ranAt ? `Last scan: ${ranAt.toLocaleTimeString()}` : "Not scanned yet"}</p>
        </div>
        <button
          type="button"
          onClick={runScan}
          disabled={running}
          className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {running ? "Scanning…" : "Run Scan Now"}
        </button>
        <p className="mt-3 text-xs text-muted-foreground">Checks account and data access settings. It does not review the app's code.</p>
      </div>

      {failed && <p role="alert" className="text-center text-sm text-destructive">The scan could not run. Please try again.</p>}

      {rows && (
        <div className="space-y-3">
          <p role="status" className="text-center text-sm font-semibold text-foreground">{passed} of {rows.length} checks passed</p>
          {rows.map((row) => {
            const check = CHECKS[row.check_key];
            if (!check) return null;
            return (
              <div key={row.check_key} className={`rounded-xl border p-4 ${row.passed ? "border-badge-customer/20 bg-badge-customer/5" : "border-accent/30 bg-accent/5"}`}>
                <div className="flex items-center gap-2">
                  {row.passed ? <CheckCircle className="h-4 w-4 shrink-0 text-badge-customer" /> : <AlertTriangle className="h-4 w-4 shrink-0 text-accent" />}
                  <span className="text-sm font-semibold text-foreground">{check.title}</span>
                  <span className={`ml-auto shrink-0 text-xs font-medium ${row.passed ? "text-badge-customer" : "text-accent"}`}>{row.passed ? "Passed" : "Needs attention"}</span>
                </div>
                {!row.passed && (
                  <div className="mt-2 space-y-1 text-xs">
                    <p className="text-muted-foreground">{check.problem}</p>
                    {check.listItems && <p className="wrap-break-word text-muted-foreground">{row.items}</p>}
                    <p className="text-foreground">What to do: {check.fix}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
