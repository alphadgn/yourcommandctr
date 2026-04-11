import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Tables } from "@/integrations/supabase/types";
import { RealtimePostgresChangesPayload } from "@supabase/supabase-js";

type Message = Tables<"messages"> & { profile_name?: string };

export const useMessages = (channel: string) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMessages = useCallback(async () => {
    const { data } = await supabase
      .from("messages")
      .select("*")
      .eq("channel", channel)
      .is("parent_id", null)
      .order("created_at", { ascending: true })
      .limit(100);

    if (data) {
      // Fetch profile names
      const userIds = [...new Set(data.map((m) => m.user_id))];
      const { data: profiles } = await supabase
        .from("profiles_public" as any)
        .select("user_id, name")
        .in("user_id", userIds) as { data: { user_id: string; name: string }[] | null };

      const nameMap = new Map(profiles?.map((p) => [p.user_id, p.name]) || []);
      setMessages(data.map((m) => ({ ...m, profile_name: nameMap.get(m.user_id) || "Unknown" })));
    }
    setLoading(false);
  }, [channel]);

  useEffect(() => {
    fetchMessages();

    const sub = supabase
      .channel(`messages:${channel}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "messages", filter: `channel=eq.${channel}` },
        (payload: RealtimePostgresChangesPayload<Tables<"messages">>) => {
          if (payload.eventType === "INSERT") {
            const newMsg = payload.new as Tables<"messages">;
            if (!newMsg.parent_id) {
              supabase.from("profiles_public" as any).select("name").eq("user_id", newMsg.user_id).single().then(({ data }: any) => {
                setMessages((prev) => [...prev, { ...newMsg, profile_name: data?.name || "Unknown" }]);
              });
            }
          } else if (payload.eventType === "UPDATE") {
            setMessages((prev) => prev.map((m) => (m.id === (payload.new as any).id ? { ...m, ...(payload.new as any) } : m)));
          } else if (payload.eventType === "DELETE") {
            setMessages((prev) => prev.filter((m) => m.id !== (payload.old as any).id));
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(sub); };
  }, [channel, fetchMessages]);

  const sendMessage = async (content: string) => {
    if (!user) return;
    await supabase.from("messages").insert({ user_id: user.id, channel, content });
  };

  const updateMessage = async (id: string, content: string) => {
    await supabase.from("messages").update({ content }).eq("id", id);
  };

  const deleteMessage = async (id: string) => {
    await supabase.from("messages").delete().eq("id", id);
  };

  return { messages, loading, sendMessage, updateMessage, deleteMessage };
};
