/** The public business numbers registered by one member. Never the private personal number. */
export function memberBusinessPhones<T extends { owner_id: string; phone: string | null }>(rows: T[], userId: string) {
  return rows.flatMap((row) => {
    const phone = row.phone?.trim();
    return row.owner_id === userId && phone ? [{ ...row, phone }] : [];
  });
}
