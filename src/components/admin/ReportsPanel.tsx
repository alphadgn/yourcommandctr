import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@/lib/router-compat";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { REPORT_REASONS } from "@/lib/reportReasons";

const TABLES = { message: "messages", review: "reviews", review_response: "review_responses" } as const;

export const ReportsPanel = () => {
  const client = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["content-reports"],
    queryFn: async () => {
      const { data: reports, error: failure } = await supabase
        .from("content_reports").select("*").eq("status", "open").order("created_at").order("id").limit(100);
      if (failure) throw failure;
      const ids = [...new Set(reports.flatMap((r) => [r.reporter_id, r.reported_user_id]))];
      const { data: profiles } = ids.length
        ? await supabase.from("profiles_public").select("user_id,name").in("user_id", ids)
        : { data: [] };
      return { reports, names: new Map((profiles ?? []).map((p) => [p.user_id, p.name])) };
    },
  });

  const resolve = async (report: Tables<"content_reports">, status: "removed" | "dismissed") => {
    if (status === "removed") {
      if (!window.confirm("Permanently remove this post?")) return;
      const { error: removal } = await supabase.from(TABLES[report.target_type as keyof typeof TABLES]).delete().eq("id", report.target_id);
      if (removal) { toast.error("Could not remove the post."); return; }
    }
    // Removing a post closes every report about it.
    let update = supabase.from("content_reports").update({ status });
    update = status === "removed"
      ? update.eq("target_type", report.target_type).eq("target_id", report.target_id)
      : update.eq("id", report.id);
    const { error: failure } = await update;
    if (failure) { toast.error("Could not close the report."); return; }
    toast.success(status === "removed" ? "Post removed" : "Report dismissed");
    await client.invalidateQueries({ queryKey: ["content-reports"] });
  };

  if (isLoading) return <p className="py-8 text-center text-sm text-muted-foreground">Loading reports...</p>;
  if (error || !data) return <p role="alert" className="py-8 text-center text-sm text-destructive">Could not load reports.</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Oldest first. To remove the member too, use <Link to="/admin/users" className="text-primary underline">Manage Users</Link>.
      </p>
      {data.reports.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No open reports.</p>}
      {data.reports.map((report) => (
        <div key={report.id} className="rounded-xl border border-border bg-card p-4 shadow-card space-y-2">
          <p className="text-sm font-semibold text-foreground">
            {REPORT_REASONS.find((r) => r.value === report.reason)?.label} · {report.target_type.replace("_", " ")}
          </p>
          <p className="text-xs text-muted-foreground">
            Posted by {data.names.get(report.reported_user_id) || "Member"} · Reported by {data.names.get(report.reporter_id) || "Member"} · {new Date(report.created_at).toLocaleString()}
          </p>
          <p className="whitespace-pre-wrap break-words rounded-lg bg-secondary p-3 text-sm text-foreground">{report.content_snapshot || "(no text)"}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" size="sm" onClick={() => void resolve(report, "removed")}>Remove post</Button>
            <Button variant="outline" size="sm" onClick={() => void resolve(report, "dismissed")}>Dismiss</Button>
          </div>
        </div>
      ))}
    </div>
  );
};
