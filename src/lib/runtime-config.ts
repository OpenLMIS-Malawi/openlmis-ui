import { create } from 'zustand';

export type RequisitionWarning = { programCode: string; periods: readonly string[] };

type RuntimeConfig = {
  reportingModules?: string[];
  supersetUrl?: string;
  legacySupersetUrl?: string;
  contactSupportUrl?: string;
  legacyUiUrl?: string;
  defaultIssueReasonId?: string;
  defaultReceiveReasonId?: string;
  kitUnpackReasonId?: string;
  unpackedFromKitReasonId?: string;
  authServerClientId?: string;
  authServerClientSecret?: string;
  dataImportMaxBytes?: number;
  requisitionWarning?: RequisitionWarning;
  featureFlags: Record<string, unknown>;
};

const DEFAULT_CONTACT_SUPPORT_URL = 'https://openlmis.atlassian.net/servicedesk/customer/portal/2';
const DEFAULT_DATA_IMPORT_MAX_BYTES = 1_024_000;

const useRuntimeConfigStore = create<RuntimeConfig>(() => ({ featureFlags: {} }));

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function asHttpsUrl(value: unknown): string | undefined {
  const url = asString(value)?.trim();
  return url && /^https:\/\//i.test(url) && URL.canParse(url) ? url : undefined;
}

function asPositiveWholeNumber(value: unknown): number | undefined {
  const text = String(value).trim();
  const number = Number(text);
  return /^\d+$/.test(text) && Number.isSafeInteger(number) && number > 0 ? number : undefined;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function loadRuntimeConfig(): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' });
    if (!response.ok) return;

    const parsed: unknown = await response.json();
    if (typeof parsed !== 'object' || parsed === null) return;

    const {
      authServerClientId,
      authServerClientSecret,
      dataImportMaxBytes,
      defaultIssueReasonId,
      defaultReceiveReasonId,
      kitUnpackReasonId,
      unpackedFromKitReasonId,
      featureFlags,
      reportingModules,
      requisitionWarningProgramCode,
      requisitionWarningPeriods,
      supersetUrl,
      legacySupersetUrl,
      contactSupportUrl,
      legacyUiUrl,
    } = parsed as Record<string, unknown>;
    const programCode = asString(requisitionWarningProgramCode)?.trim();
    const periods = asString(requisitionWarningPeriods)
      ?.split(',')
      .map((token) => token.trim())
      .filter(Boolean);
    const requisitionWarning =
      programCode &&
      periods?.length &&
      !programCode.startsWith('${') &&
      !periods.some((token) => token.startsWith('${'))
        ? { programCode, periods }
        : undefined;
    useRuntimeConfigStore.setState({
      reportingModules: asString(reportingModules)
        ?.split(',')
        .map((module) => module.trim())
        .filter((module) => /^[a-zA-Z][\w-]*$/.test(module)),
      supersetUrl: asString(supersetUrl),
      legacySupersetUrl: asString(legacySupersetUrl),
      requisitionWarning,
      contactSupportUrl: asHttpsUrl(contactSupportUrl),
      legacyUiUrl: asString(legacyUiUrl),
      defaultIssueReasonId: asString(defaultIssueReasonId),
      defaultReceiveReasonId: asString(defaultReceiveReasonId),
      kitUnpackReasonId: asString(kitUnpackReasonId),
      unpackedFromKitReasonId: asString(unpackedFromKitReasonId),
      authServerClientId: asString(authServerClientId),
      authServerClientSecret: asString(authServerClientSecret),
      dataImportMaxBytes: asPositiveWholeNumber(dataImportMaxBytes),
      featureFlags: asRecord(featureFlags),
    });
  } catch {
    window.addEventListener('online', () => void loadRuntimeConfig(), { once: true });
  }
}

export function getAuthClientCredentials(): { clientId?: string; clientSecret?: string } {
  const runtimeConfig = useRuntimeConfigStore.getState();
  return {
    clientId: runtimeConfig.authServerClientId || import.meta.env.VITE_AUTH_SERVER_CLIENT_ID,
    clientSecret:
      runtimeConfig.authServerClientSecret || import.meta.env.VITE_AUTH_SERVER_CLIENT_SECRET,
  };
}

export function getDataImportMaxBytes(): number {
  return useRuntimeConfigStore.getState().dataImportMaxBytes ?? DEFAULT_DATA_IMPORT_MAX_BYTES;
}

export function getDeploymentFlags(): Record<string, unknown> {
  return useRuntimeConfigStore.getState().featureFlags;
}

export function getReportingModules(): string[] {
  const modules = useRuntimeConfigStore.getState().reportingModules;
  return modules?.length ? [...new Set(modules)] : ['common', 'requisitions'];
}

export function getSupersetUrl(mode: 'embedded' | 'legacy'): string | undefined {
  const { supersetUrl, legacySupersetUrl } = useRuntimeConfigStore.getState();
  return mode === 'legacy' ? (legacySupersetUrl ?? supersetUrl) : supersetUrl;
}

export function useContactSupportUrl(): string {
  return useRuntimeConfigStore((state) => state.contactSupportUrl ?? DEFAULT_CONTACT_SUPPORT_URL);
}

export function useLegacyUiUrl(): string | undefined {
  const configured = useRuntimeConfigStore((state) => state.legacyUiUrl);
  return configured || asString(import.meta.env.VITE_LEGACY_UI_URL);
}

export function useDeploymentFlags(): Record<string, unknown> {
  return useRuntimeConfigStore((state) => state.featureFlags);
}

export function getDefaultIssueReasonId(): string | undefined {
  return (
    useRuntimeConfigStore.getState().defaultIssueReasonId ||
    asString(import.meta.env.VITE_DEFAULT_ISSUE_REASON_ID)
  );
}

export function getDefaultReceiveReasonId(): string | undefined {
  return (
    useRuntimeConfigStore.getState().defaultReceiveReasonId ||
    asString(import.meta.env.VITE_DEFAULT_RECEIVE_REASON_ID)
  );
}

export function getKitUnpackReasonIds() {
  const config = useRuntimeConfigStore.getState();
  return {
    kitUnpackReasonId:
      config.kitUnpackReasonId || asString(import.meta.env.VITE_KIT_UNPACK_REASON_ID),
    unpackedFromKitReasonId:
      config.unpackedFromKitReasonId || asString(import.meta.env.VITE_UNPACKED_FROM_KIT_REASON_ID),
  };
}

export function getRequisitionWarning(): RequisitionWarning | undefined {
  return useRuntimeConfigStore.getState().requisitionWarning;
}
