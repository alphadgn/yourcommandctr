import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useBlockedUsers } from "@/hooks/useBlockedUsers";
import { Button } from "@/components/ui/button";

export const BlockedMembersCard = () => {
  const { blocked, unblock } = useBlockedUsers();
  const ids = [...blocked];
  const { data: names } = useQuery({
    queryKey: ["blocked-names", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("profiles_public").select("user_id,name").in("user_id", ids);
      return new Map((data ?? []).map((row) => [row.user_id, row.name]));
    },
  });

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-card">
      <h3 className="font-heading text-lg font-bold text-foreground text-center mb-3">Blocked Members</h3>
      {ids.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground">You haven't blocked anyone.</p>
      ) : (
        <ul className="space-y-2">
          {ids.map((id) => (
            <li key={id} className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3 py-2">
              <span className="min-w-0 break-all text-sm text-foreground">{names?.get(id) || "Member"}</span>
              <Button variant="outline" size="sm" onClick={() => void unblock(id).catch((e) => toast.error(e.message))}>Unblock</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
