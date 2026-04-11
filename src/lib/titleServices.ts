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
  phoneHref: "tel:+14708455673",
};

export const formatBusinessAddress = (business: Pick<TitleBusiness, "street_address" | "city" | "state">) => {
  return [business.street_address, business.city, business.state].filter(Boolean).join(", ") || "No address";
};

export const formatPhoneHref = (phone: string) => {
  const normalized = phone.replace(/[^\d+]/g, "");

  if (normalized.startsWith("+")) {
    return `tel:${normalized}`;
  }

  if (normalized.length === 11 && normalized.startsWith("1")) {
    return `tel:+${normalized}`;
  }

  if (normalized.length === 10) {
    return `tel:+1${normalized}`;
  }

  return `tel:${normalized || phone}`;
};