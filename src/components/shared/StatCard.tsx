import { LucideIcon } from "lucide-react";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string;
  trend?: string;
  trendUp?: boolean;
}

export const StatCard = ({ icon: Icon, label, value, trend, trendUp }: StatCardProps) => (
  <div className="rounded-xl border border-border bg-card p-4 shadow-card">
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-heading font-bold text-foreground">{value}</p>
      </div>
      {trend && (
        <span className={`ml-auto text-xs font-medium ${trendUp ? "text-badge-customer" : "text-destructive"}`}>
          {trend}
        </span>
      )}
    </div>
  </div>
);
