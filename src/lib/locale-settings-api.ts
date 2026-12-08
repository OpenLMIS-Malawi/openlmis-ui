import type { AxiosRequestConfig } from 'axios';
import { client } from '@/integrations/axios';

export type CurrencySettings = {
  currencyCode: string;
  currencySymbol: string;
  currencySymbolSide: 'left' | 'right';
  currencyDecimalPlaces: number;
  groupingSize: number;
  groupingSeparator: string;
  decimalSeparator: string;
};

type LocaleSettings = CurrencySettings & { dateFormat?: string | null; timeZoneId?: string | null };

export async function fetchCurrencySettings(config?: AxiosRequestConfig) {
  const { data } = await client.get<LocaleSettings>('/localeSettings', {
    ...config,
    baseURL: '/',
    anonymous: true,
    connectionStatus: false,
    timeout: 10_000,
  });
  return data;
}
