import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@/lib/router-compat";
import type { Enums } from "@/integrations/supabase/types";
import { useInactivityTimer } from "@/hooks/useInactivityTimer";
import { isApprovedHost } from "../../supabase/functions/_shared/media-policy";

type AppRole = Enums<"app_role">;

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: { name: string | null; business_name: string | null; avatar_url: string | null; phone: string | null } | null;
  role: AppRole | null;
  loading: boolean;
  /** True until the signed-in account's role has been read. */
  roleLoading: boolean;
  canHostAuctions: boolean;
  signUp: (email: string, password: string, role: AppRole, name?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<AuthContextType["profile"]>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [roleUserId, setRoleUserId] = useState<string | null>(null);
  const [hostApproved, setHostApproved] = useState(false);

  const fetchUserData = async (userId: string) => {
    const [profileRes, roleRes] = await Promise.all([
      // Owner-only read path: private profile fields are not read from the table.
      supabase.rpc("my_profile").maybeSingle(),
      supabase.from("user_roles").select("role,auction_host_approved").eq("user_id", userId).single(),
    ]);
    if (profileRes.data) setProfile(profileRes.data);
    setRole(roleRes.data?.role ?? null);
    setHostApproved(roleRes.data?.auction_host_approved === true);
    setRoleUserId(userId);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        setTimeout(() => fetchUserData(session.user.id), 0);
      } else {
        setProfile(null);
        setRole(null);
        setHostApproved(false);
        setRoleUserId(null);
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) fetchUserData(session.user.id);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string, role: AppRole, name?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { role, name: name || email },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) throw error;
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  useInactivityTimer(!!user);

  return (
    <AuthContext.Provider value={{ session, user, profile, role, loading, roleLoading: loading || (!!user && roleUserId !== user.id), canHostAuctions: !!user && roleUserId === user.id && !loading && isApprovedHost(role ? [{ role, auction_host_approved: hostApproved }] : []), signUp, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
