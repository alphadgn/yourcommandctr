import { createMiddleware } from "@tanstack/react-start";

// Sends the signed-in member's session with every server-function call, the way
// supabase.functions.invoke used to. The client is loaded on use, not at import.
export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next(token ? { headers: { Authorization: `Bearer ${token}` } } : {});
});
