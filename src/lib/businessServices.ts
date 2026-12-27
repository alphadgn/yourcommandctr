import { Car, FileText, Gavel, KeyRound, Package, Recycle, Shield, Truck, Users, Wrench, Circle, Paintbrush, PanelsTopLeft } from "lucide-react";

// One choice per service; legacy stored types resolve to the same choice.
export const businessServices = [
  { key: "title_service", label: "Title Svc", registrationLabel: "Title Service", icon: FileText, aliases: ["title_service", "title_company"] },
  { key: "tow", label: "Towing", registrationLabel: "Tow Service", icon: Truck, aliases: ["tow", "towing_service"] },
  { key: "auto_transport", label: "Auto Transport", registrationLabel: "Auto Transport", icon: Truck, aliases: ["auto_transport"], keywords: "vehicle shipping car hauling" },
  { key: "repair", label: "Repair Shops / Mechanical Repairs", registrationLabel: "Repair Shop / Mechanical Repairs", icon: Wrench, aliases: ["repair", "repair_shop"], keywords: "mechanical repairs mechanic" },
  { key: "body_repair", label: "Body Repair", registrationLabel: "Body Repair", icon: Paintbrush, aliases: ["body_repair"] },
  { key: "locksmith", label: "Lockouts / Locksmiths", registrationLabel: "Lockouts / Locksmiths", icon: KeyRound, aliases: ["locksmith"] },
  { key: "glass_repair", label: "Glass Repair", registrationLabel: "Glass Repair", icon: PanelsTopLeft, aliases: ["glass_repair"] },
  { key: "tires", label: "Tires", registrationLabel: "Tires", icon: Circle, aliases: ["tires"] },
  { key: "broker", label: "Auto Brokers", registrationLabel: "Auto Broker", icon: Users, aliases: ["broker"] },
  { key: "local_auction", label: "Local Auctions", registrationLabel: "Local Auctions", icon: Gavel, aliases: ["local_auction"] },
  { key: "dealer", label: "Dealerships", registrationLabel: "Dealership", icon: Car, aliases: ["dealer", "dealership"] },
  { key: "insurance_provider", label: "Insurance Co", registrationLabel: "Insurance Provider", icon: Shield, aliases: ["insurance_provider"] },
  { key: "auto_parts_new", label: "Auto Parts (N)", registrationLabel: "Auto Parts (New)", icon: Package, aliases: ["auto_parts_new", "parts_store"] },
  { key: "auto_parts_used", label: "Auto Parts (U)", registrationLabel: "Auto Parts (Used / Salvage)", icon: Recycle, aliases: ["auto_parts_used"] },
] as const;

export type ServiceFilter = (typeof businessServices)[number]["key"];
export const normalizeBusinessType = (type: string): ServiceFilter | null =>
  businessServices.find((service) => (service.aliases as readonly string[]).includes(type))?.key ?? null;
export const getBusinessTypeLabel = (type: string) =>
  businessServices.find((service) => service.key === normalizeBusinessType(type))?.label ?? type.replace(/_/g, " ");
export const businessTypeSearchText = (type: string) => {
  const service = businessServices.find((entry) => entry.key === normalizeBusinessType(type));
  return service ? `${service.label} ${service.registrationLabel} ${"keywords" in service ? service.keywords : ""}` : type;
};

export const registrationBusinessTypes = businessServices.map((service) => ({ value: service.key, label: service.registrationLabel }));