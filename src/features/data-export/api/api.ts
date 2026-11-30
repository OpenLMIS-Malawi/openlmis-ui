import { fetchReportFile } from '@/lib/fetch-report';

/** Large exports outlast the shared client's default timeout. */
const EXPORT_TIMEOUT = 300_000;

/** One comma-joined `data` value: the shared client would send an array as `data[]=`. */
export const exportData = (files: readonly string[], signal: AbortSignal) =>
  fetchReportFile(
    '/exportData',
    { format: 'csv', data: files.join(',') },
    { timeout: EXPORT_TIMEOUT, signal },
  );
