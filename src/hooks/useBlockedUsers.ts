import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";

/** The signed-in member's block list. Only they can read it. */
export const useBlockedUsers = () => {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["blocks", user?.id];
  const query = useQuery({
    queryKey: key,
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_blocks").select("blocked_id").order("created_at");
      if (error) throw new Error("Could not load your blocked members.");
      return data.map((row) => row.blocked_id);
    },
  });
  const blocked = useMemo(() => new Set(query.data ?? []), [query.data]);

  const block = async (userId: string) => {
    // The database records who is blocking.
    const { error } = await supabase.from("user_blocks").insert({ blocked_id: userId } as TablesInsert<"user_blocks">);
    if (error && error.code !== "23505") throw new Error("Could not block this member. Try again.");
    await client.invalidateQueries({ queryKey: key });
  };

  const unblock = async (userId: string) => {
    const { error } = await supabase.from("user_blocks").delete().eq("blocked_id", userId);
    if (error) throw new Error("Could not unblock this member. Try again.");
    await client.invalidateQueries({ queryKey: key });
  };

  return { blocked, loading: !!user && query.isLoading, block, unblock };
};
