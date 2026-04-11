import { cn } from "@/lib/utils";

type Role = "customer" | "broker" | "dealer" | "admin" | "title_company";

const roleConfig: Record<Role, { label: string; className: string }> = {
  customer: { label: "Customer", className: "bg-badge-customer/15 text-badge-customer border-badge-customer/30" },
  broker: { label: "Broker", className: "bg-badge-broker/15 text-badge-broker border-badge-broker/30" },
  dealer: { label: "Dealer", className: "bg-badge-dealer/15 text-badge-dealer border-badge-dealer/30" },
  admin: { label: "Admin", className: "bg-badge-admin/15 text-badge-admin border-badge-admin/30" },
  title_company: { label: "Title Company", className: "bg-badge-broker/15 text-badge-broker border-badge-broker/30" },
};

export const RoleBadge = ({ role, size = "sm" }: { role: Role; size?: "sm" | "lg" }) => {
  const config = roleConfig[role] || roleConfig.customer;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border font-medium",
        config.className,
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs"
      )}
    >
      {config.label}
    </span>
  );
};
