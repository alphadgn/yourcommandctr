import { businessTypeSearchText } from "./businessServices";

export type SearchableBusiness = {
  name: string;
  type: string;
  street_address: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  phone?: string | null;
};

const normalize = (value: string) => value.toLowerCase().replace(/[_,]/g, " ");

/** Every typed word must appear in the name, type, address or phone. Keeps the given order. */
export function filterBusinesses<T extends SearchableBusiness>(rows: T[], query: string): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const text = normalize(
      [row.name, row.type, businessTypeSearchText(row.type), row.street_address, row.city, row.state, row.zip_code, row.phone, row.phone?.replace(/\D/g, "")].filter(Boolean).join(" "),
    );
    return words.every((word) => text.includes(word));
  });
}
