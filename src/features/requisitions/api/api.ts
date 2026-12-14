import { AxiosHeaders, type AxiosRequestConfig, isAxiosError } from 'axios';
import type { RejectionReason } from '@/features/reference-data/lib/types';
import type { toApprovalQuery } from '@/features/requisitions/lib/approval-search';
import { type batchSaveBody, orderBatch } from '@/features/requisitions/lib/batch';
import type { BatchResponse } from '@/features/requisitions/lib/batch-types';
import { isApprovalKind } from '@/features/requisitions/lib/capabilities';
import type { ReleaseBody, toConvertQuery } from '@/features/requisitions/lib/convert-search';
import { transformRequisition } from '@/features/requisitions/lib/transform';
import type {
  ApprovalListRow,
  ConvertListRow,
  InitiatePeriod,
  InitiateQuery,
  RequisitionRecord,
  RequisitionSearchResult,
  RequisitionStatusMessage,
  RequisitionsQuery,
} from '@/features/requisitions/lib/types';
import { client } from '@/integrations/axios';
import { fetchReport } from '@/lib/fetch-report';
import { MALAWI_REPORTS } from '@/lib/malawi-reports';
import { randomId } from '@/lib/random-id';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import type { Page } from '@/lib/types';

export async function searchRequisitions(params: RequisitionsQuery) {
  const { data } = await client.get<Page<RequisitionSearchResult>>('/requisitions/search', {
    params,
    paramsSerializer: { indexes: null },
  });
  return data;
}

export async function fetchRequisition(id: string): Promise<RequisitionRecord> {
  const { data, headers } = await client.get<RequisitionRecord>(`/v2/requisitions/${id}`);
  return { ...data, eTag: headers.etag as string | undefined };
}
export async function fetchStatusMessages(id: string) {
  const { data } = await client.get<RequisitionStatusMessage[]>(
    `/requisitions/${id}/statusMessages`,
  );
  return data;
}
export function fetchRequisitionReport(id: string) {
  return fetchReport(MALAWI_REPORTS.requisition.pdf(id), undefined);
}

export async function saveRequisition(
  record: RequisitionRecord,
  addedLineIds: readonly string[] = [],
): Promise<RequisitionRecord> {
  const scope = getSessionScope();
  const { data, headers } = await client.put<RequisitionRecord>(
    `/v2/requisitions/${record.id}`,
    transformRequisition(record, addedLineIds),
    { timeout: 0, headers: record.eTag ? { 'If-Match': record.eTag } : {} },
  );
  assertSessionScope(scope);
  return { ...data, eTag: headers.etag as string | undefined };
}

export const createRequisitionActionAttempt = () => ({
  key: randomId(),
  sessionScope: getSessionScope(),
});
export type RequisitionActionAttempt = ReturnType<typeof createRequisitionActionAttempt>;
async function transition(
  id: string,
  action: 'submit' | 'authorize' | 'skip' | 'approve' | 'reject',
  attempt: RequisitionActionAttempt,
  reasons?: readonly RejectionReason[],
) {
  assertSessionScope(attempt.sessionScope);
  try {
    const config = { timeout: 0, headers: { 'Idempotency-Key': attempt.key } };
    const path = `/requisitions/${id}/${action}`;
    const response =
      action === 'reject'
        ? await client.put(
            path,
            reasons?.map((rejectionReason) => ({ rejectionReason })),
            config,
          )
        : action === 'skip'
          ? await client.put(path, {}, config)
          : await client.post(path, {}, config);
    assertSessionScope(attempt.sessionScope);
    return response.data;
  } catch (error) {
    assertSessionScope(attempt.sessionScope);
    if (
      isAxiosError(error) &&
      error.response &&
      error.response.status !== 409 &&
      (!isApprovalKind(action) || error.response.status < 500)
    )
      attempt.key = randomId();
    throw error;
  }
}
export const submitRequisition = (id: string, attempt: RequisitionActionAttempt) =>
  transition(id, 'submit', attempt);
export const authorizeRequisition = (id: string, attempt: RequisitionActionAttempt) =>
  transition(id, 'authorize', attempt);
export const skipRequisition = (id: string, attempt: RequisitionActionAttempt) =>
  transition(id, 'skip', attempt);
export async function deleteRequisition(id: string) {
  const scope = getSessionScope();
  await client.delete(`/requisitions/${id}`, { timeout: 0 });
  assertSessionScope(scope);
}

export async function fetchPeriodsForInitiate(params: InitiateQuery) {
  const { data, headers } = await client.get<InitiatePeriod[]>('/requisitions/periodsForInitiate', {
    params,
  });
  const date =
    headers instanceof AxiosHeaders ? headers.get('date') : (headers?.date ?? headers?.Date);
  const timestamp = typeof date === 'string' ? Date.parse(date) : Number.NaN;
  return { periods: data, serverTime: Number.isFinite(timestamp) ? timestamp : undefined };
}

export async function initiateRequisition(
  params: InitiateQuery,
  attempt: RequisitionActionAttempt,
) {
  assertSessionScope(attempt.sessionScope);
  const { data } = await client.post<{ id: string }>(
    '/v2/requisitions/initiate',
    {},
    {
      params: {
        program: params.programId,
        facility: params.facilityId,
        emergency: params.emergency,
      },
      headers: { 'Idempotency-Key': attempt.key },
      timeout: 0,
    },
  );
  assertSessionScope(attempt.sessionScope);
  return data;
}

export const approveRequisition = (id: string, attempt: RequisitionActionAttempt) =>
  transition(id, 'approve', attempt);
export const rejectRequisition = (
  id: string,
  attempt: RequisitionActionAttempt,
  reasons?: readonly RejectionReason[],
) => transition(id, 'reject', attempt, reasons);
export async function fetchUnskipSetting() {
  const { data } = await client.get<{ unskipRequisition: boolean }>(
    '/requisitions/unSkipRequisition',
  );
  return data;
}

export async function fetchApprovalList(
  params: ReturnType<typeof toApprovalQuery>,
  config?: AxiosRequestConfig,
) {
  const { data } = await client.get<Page<ApprovalListRow>>(
    '/requisitions/requisitionsForApproval',
    { ...config, params, paramsSerializer: { indexes: null } },
  );
  return data;
}

export async function fetchConvertList(params: ReturnType<typeof toConvertQuery>) {
  const { data } = await client.get<Page<ConvertListRow>>('/requisitions/requisitionsForConvert', {
    params,
  });
  const seen = new Set<string>();
  return {
    ...data,
    content: data.content.filter(({ requisition }) => {
      if (seen.has(requisition.id)) return false;
      seen.add(requisition.id);
      return true;
    }),
  };
}
export async function releaseRequisitions(body: ReleaseBody) {
  const scope = getSessionScope();
  await client.post('/requisitions/batchReleases', body, {
    headers: { 'Idempotency-Key': randomId() },
    timeout: 0,
  });
  assertSessionScope(scope);
}

async function batchRequest(request: () => Promise<{ data: BatchResponse }>) {
  const scope = getSessionScope();
  try {
    const { data } = await request();
    assertSessionScope(scope);
    return data;
  } catch (error) {
    assertSessionScope(scope);
    if (
      isAxiosError(error) &&
      error.response?.status === 400 &&
      (Array.isArray(error.response.data?.requisitionDtos) ||
        Array.isArray(error.response.data?.requisitionErrors))
    )
      return error.response.data as BatchResponse;
    throw error;
  }
}
export async function fetchBatchRequisitions(ids: readonly string[]) {
  if (!ids.length) return { requisitionDtos: [], requisitionErrors: [] };
  const data = await batchRequest(() =>
    client.get('/requisitions', { params: { retrieveAll: '', id: ids.join(',') } }),
  );
  return orderBatch(data, ids);
}
export const saveBatchRequisitions = (body: ReturnType<typeof batchSaveBody>) =>
  batchRequest(() => client.put('/requisitions', body, { params: { saveAll: '' }, timeout: 0 }));
export const approveBatchRequisitions = (ids: readonly string[]) =>
  batchRequest(() =>
    client.post('/requisitions', {}, { params: { approveAll: '', id: ids.join(',') }, timeout: 0 }),
  );
