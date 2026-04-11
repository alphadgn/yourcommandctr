import { useEffect, useState } from "react";
import { Users, Plus, Trash2, Edit, Shield, X, Check } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import type { Enums } from "@/integrations/supabase/types";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";

interface ManagedUser {
  user_id: string;
  name: string | null;
  role: Enums<"app_role">;
}

const roles: Enums<"app_role">[] = ["customer", "broker", "dealer", "title_company", "admin"];

const AdminUsersPage = () => {
  const { role, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<Enums<"app_role">>("customer");
  const [editName, setEditName] = useState("");

  const fetchUsers = async () => {
    const [profilesRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("user_id, name"),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    const profiles = profilesRes.data || [];
    const rolesData = rolesRes.data || [];
    const merged: ManagedUser[] = profiles.map((p) => {
      const r = rolesData.find((r) => r.user_id === p.user_id);
      return { user_id: p.user_id, name: p.name, role: r?.role || "customer" };
    });
    setUsers(merged);
    setLoading(false);
  };

  useEffect(() => {
    if (role === "admin") fetchUsers();
  }, [role]);

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-full">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (role !== "admin") return <Navigate to="/" replace />;

  const startEdit = (u: ManagedUser) => {
    setEditingId(u.user_id);
    setEditRole(u.role);
    setEditName(u.name || "");
  };

  const saveEdit = async () => {
    if (!editingId) return;
    try {
      await Promise.all([
        supabase.from("profiles").update({ name: editName }).eq("user_id", editingId),
        supabase.from("user_roles").update({ role: editRole }).eq("user_id", editingId),
      ]);
      toast.success("User updated");
      setEditingId(null);
      fetchUsers();
    } catch {
      toast.error("Failed to update user");
    }
  };

  const deleteUser = async (userId: string) => {
    if (!confirm("Are you sure you want to remove this user's profile and role?")) return;
    const { error: roleError } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (roleError) {
      toast.error("Failed to delete role: " + roleError.message);
      return;
    }
    const { error: profileError } = await supabase.from("profiles").delete().eq("user_id", userId);
    if (profileError) {
      toast.error("Failed to delete profile: " + profileError.message);
      return;
    }
    // Also delete their businesses, notifications, messages, and bids
    await supabase.from("businesses").delete().eq("owner_id", userId);
    await supabase.from("notifications").delete().eq("user_id", userId);
    await supabase.from("messages").delete().eq("user_id", userId);
    setUsers((prev) => prev.filter((u) => u.user_id !== userId));
    toast.success("User removed");
  };

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
              <Users className="inline h-7 w-7 text-badge-admin mr-2" />
              User Management
            </h1>
            <p className="text-sm text-muted-foreground">Add, edit, or remove users</p>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary">
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">User</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Role</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.user_id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        {editingId === u.user_id ? (
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground focus:outline-none focus:border-primary w-full max-w-[200px]"
                          />
                        ) : (
                          <>
                            <p className="font-medium text-foreground">{u.name || "Unnamed"}</p>
                            <p className="text-xs text-muted-foreground">{u.user_id.slice(0, 8)}…</p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {editingId === u.user_id ? (
                          <select
                            value={editRole}
                            onChange={(e) => setEditRole(e.target.value as Enums<"app_role">)}
                            className="rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground focus:outline-none focus:border-primary"
                          >
                            {roles.map((r) => (
                              <option key={r} value={r}>{r}</option>
                            ))}
                          </select>
                        ) : (
                          <RoleBadge role={u.role} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {editingId === u.user_id ? (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={saveEdit} className="rounded p-1.5 text-badge-customer hover:bg-secondary"><Check className="h-4 w-4" /></button>
                            <button onClick={() => setEditingId(null)} className="rounded p-1.5 text-destructive hover:bg-secondary"><X className="h-4 w-4" /></button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => startEdit(u)} className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"><Edit className="h-4 w-4" /></button>
                            <button onClick={() => deleteUser(u.user_id)} className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-4 py-8 text-center text-sm text-muted-foreground">No users found</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default AdminUsersPage;
