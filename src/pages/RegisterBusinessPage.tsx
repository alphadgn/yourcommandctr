import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { BackButton } from "@/components/layout/BackButton";
import Footer from "@/components/layout/Footer";
import { Building2 } from "lucide-react";

const businessTypes = [
  { value: "dealer", label: "Dealer" },
  { value: "broker", label: "Broker" },
  { value: "repair", label: "Repair Shop" },
  { value: "tow", label: "Tow Service" },
  { value: "parts_store", label: "Parts Store" },
  { value: "title_service", label: "Title Service" },
];

const daysOfWeek = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

const RegisterBusinessPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: "dealer",
    description: "",
    phone: "",
    location_lat: "",
    location_lng: "",
    open_time: "09:00",
    close_time: "17:00",
    open_days: ["monday", "tuesday", "wednesday", "thursday", "friday"] as string[],
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error("You must be signed in to register a business");
      return;
    }
    if (!form.name.trim()) {
      toast.error("Business name is required");
      return;
    }
    setLoading(true);
    const { error } = await supabase.from("businesses").insert({
      name: form.name.trim(),
      type: form.type,
      description: form.description.trim() || null,
      phone: form.phone.trim() || null,
      location_lat: form.location_lat ? parseFloat(form.location_lat) : null,
      location_lng: form.location_lng ? parseFloat(form.location_lng) : null,
      owner_id: user.id,
    } as any);
    setLoading(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Business registered! Subscribe to appear on the map.");
      navigate("/profile");
    }
  };

  const update = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const toggleDay = (day: string) => {
    setForm((f) => ({
      ...f,
      open_days: f.open_days.includes(day)
        ? f.open_days.filter((d) => d !== day)
        : [...f.open_days, day],
    }));
  };

  return (
    <div className="min-h-full flex flex-col">
      <div className="flex-1 p-4 md:p-6">
        <BackButton />
        <div className="mb-6">
          <h1 className="text-2xl font-heading font-bold text-foreground md:text-3xl">Register Your Business</h1>
          <p className="text-sm text-muted-foreground">
            Register and subscribe to appear on the Discover map
          </p>
        </div>

        <form onSubmit={handleSubmit} className="max-w-lg space-y-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Business Name *</label>
            <input
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              placeholder="Your business name"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Business Type *</label>
            <select
              value={form.type}
              onChange={(e) => update("type", e.target.value)}
              className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
            >
              {businessTypes.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Description</label>
            <textarea
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none resize-none"
              placeholder="What does your business offer?"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              placeholder="(555) 123-4567"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Opens At</label>
              <input
                value={form.open_time}
                onChange={(e) => update("open_time", e.target.value)}
                type="time"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Closes At</label>
              <input
                value={form.close_time}
                onChange={(e) => update("close_time", e.target.value)}
                type="time"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1">Open Days</label>
            <div className="flex flex-wrap gap-2">
              {daysOfWeek.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition-colors ${
                    form.open_days.includes(day)
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground border border-border"
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Latitude</label>
              <input
                value={form.location_lat}
                onChange={(e) => update("location_lat", e.target.value)}
                type="number"
                step="any"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                placeholder="33.7490"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Longitude</label>
              <input
                value={form.location_lng}
                onChange={(e) => update("location_lng", e.target.value)}
                type="number"
                step="any"
                className="w-full rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                placeholder="-84.3880"
              />
            </div>
          </div>

          <div className="rounded-lg border border-accent/30 bg-accent/5 p-3">
            <p className="text-xs text-muted-foreground">
              <strong className="text-accent">Note:</strong> Your business will only appear on the Discover map after you subscribe to a premium plan ($29.99/mo). Parts stores are visible for free.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-primary px-5 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            <Building2 className="h-4 w-4" />
            {loading ? "Registering..." : "Register Business"}
          </button>
        </form>
      </div>
      <Footer />
    </div>
  );
};

export default RegisterBusinessPage;
