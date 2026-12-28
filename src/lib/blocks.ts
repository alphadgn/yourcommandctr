/** Voice identities are `voice-<user id>-<session id>`; returns the user id, or "" if unrecognised. */
export const participantUserId = (identity: string) =>
  /^(?:voice|host|viewer)-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-/i.exec(identity)?.[1] ?? "";

export const withoutBlocked = <T,>(rows: T[], author: (row: T) => string, blocked: ReadonlySet<string>) =>
  rows.filter((row) => !blocked.has(author(row)));
