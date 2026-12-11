import type { LockoutsQuery } from '@/features/users/lib/lockouts-search';
import { toSavedAssignment } from '@/features/users/lib/role-assignments';
import type { AuthUser, UserDetails, UserListItem, UsersQuery } from '@/features/users/lib/types';
import {
  toAuthUser,
  toContactDetails,
  toUserRecord,
  type UserFormValues,
} from '@/features/users/lib/user-form';
import { client } from '@/integrations/axios';
import { getIfExists } from '@/lib/http';
import { assertSessionScope, getSessionScope } from '@/lib/session-scope';
import type { Page } from '@/lib/types';
import type { RoleAssignment, User, UserContactDetails, UserRecord } from '@/lib/user-types';

// Spring binds repeated params (`id=a&id=b`), not axios's default `id[]=a`.
const repeatArrays = { indexes: null };

// The API has no "any of these fields" search, so each field is matched in full and the ids merged.
const MATCH_LIMIT = 10_000;
const MATCHED_USER_FIELDS = ['username', 'firstName', 'lastName'] as const;

function emptyPage<T>({ page, size }: Pick<UsersQuery, 'page' | 'size'>): Page<T> {
  return { content: [], totalElements: 0, totalPages: 0, number: page, size };
}

type ContactFilter = { id?: string[]; email?: string; size?: number };

async function fetchContactDetails(params: ContactFilter, signal?: AbortSignal) {
  const { data } = await client.get<Page<UserContactDetails>>('/userContactDetails', {
    params,
    paramsSerializer: repeatArrays,
    ...(signal && { signal }),
  });
  return data.content;
}

/** Ids of users whose username, first name, last name or email contains `term`, or whose full name matches it. */
export async function findMatchingUserIds(term: string): Promise<string[]> {
  const [firstName, ...rest] = term.split(/\s+/);
  const lastName = rest.join(' ');
  const lookups = MATCHED_USER_FIELDS.map((field) => ({ [field]: term }));
  // A full name as the list shows it, "John Smith", lives in two fields, so it gets its own lookup.
  if (firstName && lastName) lookups.push({ firstName, lastName });

  const [contacts, ...pages] = await Promise.all([
    fetchContactDetails({ email: term }),
    ...lookups.map((params) =>
      client.get<Page<User>>('/users', { params: { ...params, size: MATCH_LIMIT } }),
    ),
  ]);
  return [
    ...new Set([
      ...contacts.map((contact) => contact.referenceDataUserId),
      ...pages.flatMap(({ data }) => data.content.map((user) => user.id)),
    ]),
  ];
}

/** One page of users with their emails; `ids`, when given, narrows the users to a search's matches. */
export async function fetchUsers(query: UsersQuery, ids?: string[]): Promise<Page<UserListItem>> {
  const { page, size, sort, active } = query;
  if (ids?.length === 0) return emptyPage(query);

  // The search endpoint takes the ids in the body, so a long list never hits a URL length limit.
  const { data: users } = await client.post<Page<User>>(
    '/users/search',
    { id: ids, active },
    { params: { page, size, sort } },
  );

  return withUserEmails(users);
}

async function withUserEmails<T extends User>(
  users: Page<T>,
  fetchContacts = fetchContactDetails,
): Promise<Page<T & { email: string | null }>> {
  if (users.content.length === 0) return { ...users, content: [] };

  const contacts = await fetchContacts({ id: users.content.map((user) => user.id) });
  const emails = new Map(
    contacts.map((contact) => [contact.referenceDataUserId, contact.emailDetails?.email ?? null]),
  );

  return {
    ...users,
    content: users.content.map((user) => ({ ...user, email: emails.get(user.id) ?? null })),
  };
}

type LockedUserRecord = User & {
  lockedOut: boolean;
  lastUnsuccessfulAuthenticationAttemptDate?: string | null;
};

export type LockedUser = LockedUserRecord & { email: string | null };

const LOCKOUT_PAGE_SIZE = 100;

export async function fetchLockedUsers(query: LockoutsQuery, signal?: AbortSignal) {
  const { email, page, size, ...filters } = query;
  const read = async (page: number, size: number, id?: string[]) => {
    const { data } = await client.get<Page<LockedUserRecord>>('/users', {
      params: { ...filters, lockedOut: true, page, size, id },
      paramsSerializer: repeatArrays,
      ...(signal && { signal }),
    });
    return data;
  };

  const fetchPageEmails = (users: Page<LockedUserRecord>) =>
    withUserEmails(users, (params) => fetchContactDetails({ ...params, size }, signal));

  if (!email) return fetchPageEmails(await read(page, size));

  const ids = new Set<string>();
  for (let contactPage = 0; ; contactPage += 1) {
    const { data } = await client.get<Page<UserContactDetails>>('/userContactDetails', {
      params: { email, page: contactPage, size: LOCKOUT_PAGE_SIZE },
      ...(signal && { signal }),
    });
    for (const contact of data.content) ids.add(contact.referenceDataUserId);
    if (contactPage + 1 >= (data.totalPages ?? 1)) break;
  }
  if (ids.size === 0) return emptyPage<LockedUser>(query);
  if (ids.size <= LOCKOUT_PAGE_SIZE) return fetchPageEmails(await read(page, size, [...ids]));

  // Large email searches can exceed the gateway's request URL limit.
  const matches: LockedUserRecord[] = [];
  for (let lockedPage = 0; ; lockedPage += 1) {
    const data = await read(lockedPage, LOCKOUT_PAGE_SIZE);
    matches.push(...data.content.filter(({ id }) => ids.has(id)));
    if (lockedPage + 1 >= (data.totalPages ?? 1)) break;
  }
  return fetchPageEmails({
    content: matches.slice(page * size, (page + 1) * size),
    totalElements: matches.length,
    totalPages: Math.ceil(matches.length / size),
    number: page,
    size,
  });
}

export type UnlockResults = {
  unlocked: string[];
  notFound: string[];
  failed: string[];
};

export async function unlockUsers(ids: string[]) {
  const { data } = await client.post<UnlockResults>('/users/auth/unlock', ids);
  return data;
}

export async function fetchUserDetails(id: string): Promise<UserDetails> {
  const [{ data: user }, contact, auth] = await Promise.all([
    client.get<UserRecord>(`/users/${id}`),
    getIfExists<UserContactDetails>(`/userContactDetails/${id}`),
    getIfExists<AuthUser>(`/users/auth/${id}`),
  ]);
  return { user, contact, auth };
}

/** Creates the user, then its contact details and sign-in account; undoes the user if either fails. */
export async function createUser(values: UserFormValues): Promise<UserRecord> {
  const scope = getSessionScope();
  const { data: user } = await client.put<UserRecord>('/users', toUserRecord(values));

  try {
    assertSessionScope(scope);
    await client.put(`/userContactDetails/${user.id}`, toContactDetails(user.id, values));
    assertSessionScope(scope);
    await client.post('/users/auth', toAuthUser(user.id, values));
  } catch (error) {
    assertSessionScope(scope);
    // Without this a retry would fail on the username the half-created user still holds.
    await client.delete(`/users/${user.id}`).catch(() => undefined);
    throw error;
  }

  return user;
}

/** One after another, so a rejected step stops the rest instead of leaving them half applied. */
export async function updateUser(details: UserDetails, values: UserFormValues): Promise<void> {
  const { id } = details.user;
  const { data: user } = await client.get<UserRecord>(`/users/${id}`);
  await client.put('/users', toUserRecord(values, user));
  await client.put(`/userContactDetails/${id}`, toContactDetails(id, values, details.contact));
  await client.post('/users/auth', toAuthUser(id, values));
}

export async function setUserPassword(username: string, newPassword: string): Promise<void> {
  await client.post('/users/auth/passwordReset', { username, newPassword });
}

/** Emails a link where the user chooses a password themselves. */
export async function sendPasswordResetEmail(email: string): Promise<void> {
  await client.post('/users/auth/forgotPassword', undefined, { params: { email } });
}

/** Every user by username, for picking one; the list is short enough to search in the browser. */
export async function fetchAllUsers(): Promise<User[]> {
  const { data } = await client.get<Page<User>>('/users', { params: { sort: 'username,asc' } });
  return data.content;
}

/** Replaces only the roles, on the user as it is now, so edits made elsewhere meanwhile survive. */
export async function updateUserRoles(
  userId: string,
  roleAssignments: RoleAssignment[],
): Promise<UserRecord> {
  const { data: user } = await client.get<UserRecord>(`/users/${userId}`);
  const { data: saved } = await client.put<UserRecord>('/users', {
    ...user,
    roleAssignments: roleAssignments.map(toSavedAssignment),
  });
  return saved;
}
