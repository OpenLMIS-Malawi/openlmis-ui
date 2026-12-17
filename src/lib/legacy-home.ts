export function legacyHome(base: string, configured?: string): string {
  if (configured) return configured;
  const path = base.replace(/\/+$/, '');
  return path.slice(0, path.lastIndexOf('/') + 1) || '/';
}
