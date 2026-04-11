import { useEffect, useState } from "react";
import { Users, Trash2, Edit, X, Check, Building2, Plus, MapPin, Phone, Star, MessageSquare } from "lucide-react";
import { RoleBadge } from "@/components/shared/RoleBadge";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import type { Enums, Tables } from "@/integrations/supabase/types";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { StarRating } from "@/components/reviews/BusinessReviews";

interface ManagedUser {
  user_id: string;
  name: string | null;
  role: Enums<"app_role">;
}

const roles: Enums<"app_role">[] = ["customer", "broker", "dealer", "title_company", "admin"];

const AdminUsersPage = () => {
  const { role, loading: authLoading } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [businesses, setBusinesses] = useState<Tables<"businesses">[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"users" | "businesses" | "reviews">("users");
  const [reviews, setReviews] = useState<any[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<Enums<"app_role">>("customer");
  const [editName, setEditName] = useState("");
  // Business editing
  const [editBizId, setEditBizId] = useState<string | null>(null);
  const [editBizName, setEditBizName] = useState("");
  const [editBizPhone, setEditBizPhone] = useState("");
  const [editBizAddress, setEditBizAddress] = useState("");
  const [editBizCity, setEditBizCity] = useState("");
  const [editBizState, setEditBizState] = useState("");
  const [editBizZip, setEditBizZip] = useState("");

  const fetchData = async () => {
    const [profilesRes, rolesRes, bizRes, reviewsRes] = await Promise.all([
      supabase.from("profiles").select("user_id, name"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("businesses").select("*").order("name"),
      supabase.from("reviews").select("*").order("created_at", { ascending: false }),
    ]);
    const profiles = profilesRes.data || [];
    const rolesData = rolesRes.data || [];
    const merged: ManagedUser[] = profiles.map((p) => {
      const r = rolesData.find((r) => r.user_id === p.user_id);
      return { user_id: p.user_id, name: p.name, role: r?.role || "customer" };
    });
    setUsers(merged);
    setBusinesses((bizRes.data as Tables<"businesses">[]) || []);
    // Enrich reviews with names and responses
    const reviewData = reviewsRes.data || [];
    const reviewUserIds = [...new Set(reviewData.map((r: any) => r.user_id))];
    const reviewBizIds = [...new Set(reviewData.map((r: any) => r.business_id))];
    const [reviewProfilesRes, responsesRes] = await Promise.all([
      reviewUserIds.length > 0 ? supabase.from("profiles").select("user_id, name").in("user_id", reviewUserIds) : { data: [] },
      reviewData.length > 0 ? supabase.from("review_responses").select("*").in("review_id", reviewData.map((r: any) => r.id)) : { data: [] },
    ]);
    const enrichedReviews = reviewData.map((r: any) => ({
      ...r,
      reviewer_name: (reviewProfilesRes.data || []).find((p: any) => p.user_id === r.user_id)?.name || "Anonymous",
      business_name: (bizRes.data || []).find((b: any) => b.id === r.business_id)?.name || "Unknown Business",
      response: (responsesRes.data || []).find((resp: any) => resp.review_id === r.id) || null,
    }));
    setReviews(enrichedReviews);
    setLoading(false);
  };

  useEffect(() => {
    if (role === "admin") fetchData();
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
      fetchData();
    } catch {
      toast.error("Failed to update user");
    }
  };

  const deleteUser = async (userId: string) => {
    if (!confirm("Are you sure you want to remove this user's profile and role?")) return;
    const { error: roleError } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (roleError) { toast.error("Failed to delete role: " + roleError.message); return; }
    const { error: profileError } = await supabase.from("profiles").delete().eq("user_id", userId);
    if (profileError) { toast.error("Failed to delete profile: " + profileError.message); return; }
    await supabase.from("businesses").delete().eq("owner_id", userId);
    await supabase.from("notifications").delete().eq("user_id", userId);
    await supabase.from("messages").delete().eq("user_id", userId);
    setUsers((prev) => prev.filter((u) => u.user_id !== userId));
    setBusinesses((prev) => prev.filter((b) => b.owner_id !== userId));
    toast.success("User removed");
  };

  // Business management
  const startBizEdit = (biz: Tables<"businesses">) => {
    setEditBizId(biz.id);
    setEditBizName(biz.name);
    setEditBizPhone(biz.phone || "");
    setEditBizAddress(biz.street_address || "");
    setEditBizCity(biz.city || "");
    setEditBizState(biz.state || "");
    setEditBizZip(biz.zip_code || "");
  };

  const saveBizEdit = async () => {
    if (!editBizId) return;
    const { error } = await supabase.from("businesses").update({
      name: editBizName,
      phone: editBizPhone || null,
      street_address: editBizAddress || null,
      city: editBizCity || null,
      state: editBizState || null,
      zip_code: editBizZip || null,
    }).eq("id", editBizId);
    if (error) { toast.error(error.message); return; }
    toast.success("Business updated");
    setEditBizId(null);
    fetchData();
  };

  const deleteBusiness = async (id: string) => {
    if (!confirm("Delete this business?")) return;
    const { error } = await supabase.from("businesses").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    setBusinesses((prev) => prev.filter((b) => b.id !== id));
    toast.success("Business deleted");
  };

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">
              <Users className="inline h-7 w-7 text-badge-admin mr-2" />
              User & Business Management
            </h1>
            <p className="text-sm text-muted-foreground">Manage users and businesses</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setTab("users")}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === "users" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="h-3.5 w-3.5" /> Users ({users.length})
          </button>
          <button
            onClick={() => setTab("businesses")}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === "businesses" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" /> Businesses ({businesses.length})
          </button>
          <button
            onClick={() => setTab("reviews")}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === "reviews" ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <Star className="h-3.5 w-3.5" /> Reviews ({reviews.length})
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : tab === "reviews" ? (
          <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
            <div className="divide-y divide-border">
              {reviews.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">No reviews yet</p>
              ) : reviews.map((review: any) => (
                <div key={review.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm font-medium text-foreground">{review.reviewer_name}</span>
                      <span className="text-xs text-muted-foreground ml-2">on {review.business_name}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">{new Date(review.created_at).toLocaleDateString()}</span>
                      <button onClick={async () => {
                        if (!confirm("Delete this review and its response?")) return;
                        await supabase.from("reviews").delete().eq("id", review.id);
                        toast.success("Review deleted"); fetchData();
                      }} className="text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <StarRating rating={review.rating} />
                  {review.comment && <p className="text-xs text-muted-foreground">{review.comment}</p>}
                  {review.response && (
                    <div className="ml-4 rounded-lg border border-primary/20 bg-primary/5 p-2 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-primary">Business Response</span>
                        <button onClick={async () => {
                          if (!confirm("Delete this response?")) return;
                          await supabase.from("review_responses").delete().eq("id", review.response.id);
                          toast.success("Response deleted"); fetchData();
                        }} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="text-xs text-foreground">{review.response.response}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : tab === "users" ? (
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
                          <input value={editName} onChange={(e) => setEditName(e.target.value)} className="rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground focus:outline-none focus:border-primary w-full max-w-[200px]" />
                        ) : (
                          <>
                            <p className="font-medium text-foreground">{u.name || "Unnamed"}</p>
                            <p className="text-xs text-muted-foreground">{u.user_id.slice(0, 8)}…</p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {editingId === u.user_id ? (
                          <select value={editRole} onChange={(e) => setEditRole(e.target.value as Enums<"app_role">)} className="rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground focus:outline-none focus:border-primary">
                            {roles.map((r) => (<option key={r} value={r}>{r}</option>))}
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
                    <tr><td colSpan={3} className="px-4 py-8 text-center text-sm text-muted-foreground">No users found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Businesses tab */
          <div className="rounded-xl border border-border bg-card shadow-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-secondary">
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground">Business</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Address</th>
                    <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">Phone</th>
                    <th className="px-4 py-3 text-right font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {businesses.map((biz) => (
                    <tr key={biz.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        {editBizId === biz.id ? (
                          <div className="space-y-1">
                            <input value={editBizName} onChange={(e) => setEditBizName(e.target.value)} placeholder="Name" className="rounded border border-border bg-secondary px-2 py-1 text-sm text-foreground focus:outline-none focus:border-primary w-full" />
                            <div className="md:hidden space-y-1">
                              <input value={editBizAddress} onChange={(e) => setEditBizAddress(e.target.value)} placeholder="Street Address" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-full" />
                              <div className="flex gap-1">
                                <input value={editBizCity} onChange={(e) => setEditBizCity(e.target.value)} placeholder="City" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary flex-1" />
                                <input value={editBizState} onChange={(e) => setEditBizState(e.target.value)} placeholder="State" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-16" />
                                <input value={editBizZip} onChange={(e) => setEditBizZip(e.target.value)} placeholder="Zip" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-20" />
                              </div>
                              <input value={editBizPhone} onChange={(e) => setEditBizPhone(e.target.value)} placeholder="Phone" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-full" />
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="font-medium text-foreground">{biz.name}</p>
                            <p className="text-[10px] text-muted-foreground capitalize">{biz.type.replace(/_/g, " ")}</p>
                            <div className="md:hidden text-xs text-muted-foreground mt-0.5">
                              {[biz.street_address, biz.city, biz.state, biz.zip_code].filter(Boolean).join(", ") || "No address"}
                              {biz.phone && <span className="block text-primary">{biz.phone}</span>}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        {editBizId === biz.id ? (
                          <div className="space-y-1">
                            <input value={editBizAddress} onChange={(e) => setEditBizAddress(e.target.value)} placeholder="Street" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-full" />
                            <div className="flex gap-1">
                              <input value={editBizCity} onChange={(e) => setEditBizCity(e.target.value)} placeholder="City" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary flex-1" />
                              <input value={editBizState} onChange={(e) => setEditBizState(e.target.value)} placeholder="ST" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-12" />
                              <input value={editBizZip} onChange={(e) => setEditBizZip(e.target.value)} placeholder="Zip" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-16" />
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {[biz.street_address, biz.city, biz.state, biz.zip_code].filter(Boolean).join(", ") || "No address"}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 hidden md:table-cell">
                        {editBizId === biz.id ? (
                          <input value={editBizPhone} onChange={(e) => setEditBizPhone(e.target.value)} placeholder="Phone" className="rounded border border-border bg-secondary px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary w-full" />
                        ) : (
                          <p className="text-xs text-muted-foreground">{biz.phone || "—"}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {editBizId === biz.id ? (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={saveBizEdit} className="rounded p-1.5 text-badge-customer hover:bg-secondary"><Check className="h-4 w-4" /></button>
                            <button onClick={() => setEditBizId(null)} className="rounded p-1.5 text-destructive hover:bg-secondary"><X className="h-4 w-4" /></button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => startBizEdit(biz)} className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"><Edit className="h-4 w-4" /></button>
                            <button onClick={() => deleteBusiness(biz.id)} className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {businesses.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-muted-foreground">No businesses found</td></tr>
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
