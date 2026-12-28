import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface ScanRow {
  check_key: string;
  passed: boolean;
  issue_count: number;
  items: string | null;
}

const CHECKS: Record<string, { title: string; problem: (count: number) => string; fix: string; listItems: boolean }> = {
  table_access_rules: {
    title: "Access rules on stored data",
    problem: () => "Some stored data has no access rules.",
    fix: "Ask Lovable to add access rules to the listed items.",
    listItems: true,
  },
  open_writes: {
    title: "No open editing rules",
    problem: () => "Some rules let anyone add or change records.",
    fix: "Ask Lovable to restrict the listed rules.",
    listItems: true,
  },
  visitor_actions: {
    title: "Protected actions closed to visitors",
    problem: () => "Signed-out visitors can run protected actions.",
    fix: "Ask Lovable to close the listed actions to visitors.",
    listItems: true,
  },
  phone_privacy: {
    title: "Personal phone numbers locked",
    problem: () => "Administrators can still read personal numbers directly, skipping the logged view.",
    fix: "After you publish, ask Lovable to apply the phone privacy lock.",
    listItems: false,
  },
  admin_two_step: {
    title: "Two-step verification for administrators",
    problem: (count) => `${count} administrator account(s) sign in without it.`,
    fix: "Each administrator turns it on from their Profile page.",
    listItems: false,
  },
};

export function SecurityPanel() {
  const latest = useQuery({
    queryKey: ["security-scan"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("security_scans")
        .select("ran_at, source, results")
        .order("ran_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    // Picks up an automatic scan while the screen stays open.
    refetchInterval: 60000,
  });
  const scan = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_security_scan");
      if (error) throw error;
      await latest.refetch();
    },
  });

  const last = latest.data;
  const rows = (last?.results ?? []) as unknown as ScanRow[];
  const passed = rows.filter((row) => row.passed).length;
  const lastLabel = latest.isPending
    ? "Loading…"
    : last
      ? `Last scan: ${new Date(last.ran_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} (${last.source === "schedule" ? "automatic" : "run by an administrator"})`
      : latest.isError
        ? "Past results could not be loaded"
        : "Not scanned yet";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-heading text-lg font-bold text-foreground">Security Scanner</h3>
          <p className="text-xs text-muted-foreground">{lastLabel}</p>
        </div>
        <button
          type="button"
          onClick={() => scan.mutate()}
          disabled={scan.isPending}
          className="rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {scan.isPending ? "Scanning…" : "Run Scan Now"}
        </button>
        <p className="mt-3 text-xs text-muted-foreground">
          Also runs every 6 hours on your published site. It checks account and data access settings, not the app's code.
        </p>
      </div>

      {scan.isError && <p role="alert" className="text-center text-sm text-destructive">The scan could not run. Please try again.</p>}

      {rows.length > 0 && (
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
                    <p className="text-muted-foreground">{check.problem(row.issue_count)}</p>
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
