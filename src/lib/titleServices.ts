import { formatPhoneHref } from "@/lib/contactLinks";

export interface TitleBusiness {
  id: string;
  name: string;
  phone: string | null;
  street_address: string | null;
  city: string | null;
  state: string | null;
}

export const titleServicesContact = {
  email: "Howcanweassist.com@gmail.com",
  phoneDisplay: "(470) 845-5673",
  phoneHref: formatPhoneHref("(470) 845-5673"),
};

export const formatBusinessAddress = (business: Pick<TitleBusiness, "street_address" | "city" | "state">) => {
  return [business.street_address, business.city, business.state].filter(Boolean).join(", ") || "No address";
};

export { formatPhoneHref } from "@/lib/contactLinks";