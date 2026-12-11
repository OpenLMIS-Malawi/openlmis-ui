import {
  type DefaultSort,
  tableSearchSchema,
  textFilterSchema,
  toPaginationState,
  toSortParam,
} from '@/lib/table-search';

const sortFields = ['username', 'firstName', 'lastName'] as const;
export const LOCKOUTS_SORT: DefaultSort = { id: 'username', desc: false };
export const LOCKOUTS_FILTERS = ['username', 'firstName', 'lastName', 'email'] as const;

export const lockoutsSearchSchema = tableSearchSchema(sortFields).extend({
  username: textFilterSchema,
  firstName: textFilterSchema,
  lastName: textFilterSchema,
  email: textFilterSchema,
});

export type LockoutsSearch = ReturnType<typeof lockoutsSearchSchema.parse>;

export const CLEARED_LOCKOUT_FILTERS = {
  page: undefined,
  username: undefined,
  firstName: undefined,
  lastName: undefined,
  email: undefined,
};

export function toLockoutsQuery(search: LockoutsSearch) {
  const { pageIndex, pageSize } = toPaginationState(search);
  return {
    page: pageIndex,
    size: pageSize,
    sort: toSortParam(search, LOCKOUTS_SORT),
    username: search.username?.trim(),
    firstName: search.firstName?.trim(),
    lastName: search.lastName?.trim(),
    email: search.email?.trim(),
  };
}

export type LockoutsQuery = ReturnType<typeof toLockoutsQuery>;
