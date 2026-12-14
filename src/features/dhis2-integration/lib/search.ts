import { z } from 'zod';
import { tableSearchSchema, toPaginationState, toSortParam } from '@/lib/table-search';

export const DHIS2_TABS = ['logs', 'schedule', 'configuration'] as const;
export type Dhis2Tab = (typeof DHIS2_TABS)[number];
export type ManagementTab = Exclude<Dhis2Tab, 'logs'>;

export const DHIS2_SORT = {
  logs: { id: 'startDate', desc: true },
  schedule: { id: 'cronExpression', desc: false },
  configuration: { id: 'name', desc: false },
} as const;

const SORT_FIELDS = {
  logs: ['startDate', 'endDate'],
  schedule: ['cronExpression', 'description'],
  configuration: ['name', 'targetUrl'],
} satisfies Record<Dhis2Tab, readonly string[]>;

const dialogId = z.uuid().optional().catch(undefined);

export const dhis2SearchSchema = tableSearchSchema([
  'startDate',
  'endDate',
  'cronExpression',
  'description',
  'name',
  'targetUrl',
])
  .extend({
    tab: z.enum(['schedule', 'configuration']).optional().catch(undefined),
    edit: z
      .union([z.literal('new'), z.uuid()])
      .optional()
      .catch(undefined),
    delete: dialogId,
    run: dialogId,
    response: dialogId,
  })
  .transform(({ tab, edit, delete: remove, run, response, ...search }) => ({
    ...search,
    sort: search.sort && SORT_FIELDS[tab ?? 'logs'].includes(search.sort) ? search.sort : undefined,
    tab,
    edit: tab ? edit : undefined,
    delete: tab && !edit ? remove : undefined,
    run: tab === 'schedule' && !edit && !remove ? run : undefined,
    response: !tab ? response : undefined,
  }));

export type Dhis2Search = z.output<typeof dhis2SearchSchema>;

export const CLOSED_DIALOGS = {
  edit: undefined,
  delete: undefined,
  run: undefined,
  response: undefined,
} satisfies Partial<Dhis2Search>;

export function dhis2ListParams(search: Dhis2Search) {
  const { pageIndex, pageSize } = toPaginationState(search);
  return {
    page: pageIndex,
    size: pageSize,
    sort: toSortParam(search, DHIS2_SORT[search.tab ?? 'logs']),
  };
}
