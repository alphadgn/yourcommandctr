// Addresses this app is served from. Payment pages only ever return to one of these.
export const PRIMARY_ORIGIN = 'https://yourautocc.pro';
const TRUSTED_ORIGINS = new Set([
  PRIMARY_ORIGIN,
  'https://www.yourautocc.pro',
  'https://yourcommandctr.lovable.app',
  'https://id-preview--f9906179-02d7-43bb-ab3b-65551325cbb7.lovable.app',
  'https://f9906179-02d7-43bb-ab3b-65551325cbb7.lovableproject.com',
]);
export const trustedOrigin = (origin: string | null | undefined) =>
  origin && TRUSTED_ORIGINS.has(origin) ? origin : PRIMARY_ORIGIN;
