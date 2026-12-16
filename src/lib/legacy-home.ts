import { getLegacyUiUrl } from '@/lib/runtime-config';

export function legacyHome(base: string): string {
  const configured = getLegacyUiUrl();
  if (configured) return configured;
  const path = base.replace(/\/+$/, '');
  return path.slice(0, path.lastIndexOf('/') + 1) || '/';
}
