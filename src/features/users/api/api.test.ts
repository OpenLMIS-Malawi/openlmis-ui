import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionEndedError } from '@/features/auth/lib/session';
import { useLoginData } from '@/features/auth/store/login-data';
import {
  createUser,
  fetchLockedUsers,
  fetchUserDetails,
  fetchUsers,
  findMatchingUserIds,
  sendPasswordResetEmail,
  setUserPassword,
  updateUser,
  updateUserRoles,
} from '@/features/users/api/api';
import { toLockoutsQuery } from '@/features/users/lib/lockouts-search';
import { assignmentKey } from '@/features/users/lib/role-assignments';
import type { UsersQuery } from '@/features/users/lib/types';
import { useRoleDraft } from '@/features/users/lib/use-role-draft';
import { EMPTY_USER_FORM } from '@/features/users/lib/user-form';
import { client } from '@/integrations/axios';

vi.mock('@/integrations/axios', () => ({
  client: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const get = vi.mocked(client.get);
const post = vi.mocked(client.post);
const put = vi.mocked(client.put);
const remove = vi.mocked(client.delete);

const query: UsersQuery = { page: 0, size: 10, sort: 'username,asc' };

const page = <T>(content: T[], totalElements = content.length) => ({
  data: { content, totalElements, totalPages: 1, number: 0, size: 10 },
});

const ada = { id: 'u1', username: 'ada', firstName: 'Ada', lastName: 'Lovelace', active: true };
const alan = { id: 'u2', username: 'alan', firstName: 'Alan', lastName: 'Turing', active: false };

const contact = (id: string, email: string | null) => ({
  referenceDataUserId: id,
  emailDetails: { email },
});

beforeEach(() => {
  get.mockReset();
  post.mockReset();
  put.mockReset();
  remove.mockReset();
});

it('intersects a large email result with locked users before taking the requested page', async () => {
  const email = 'example.org';
  const query = toLockoutsQuery({ email, firstName: ' A ', size: 1, page: 2 });
  const resultPage = <T>(content: T[], totalPages: number) => {
    const response = page(content);
    return { data: { ...response.data, totalPages } };
  };
  const other = { ...alan, id: 'outside-email-filter', lockedOut: true };
  get
    .mockResolvedValueOnce(
      resultPage(
        [
          contact(ada.id, email),
          ...Array.from({ length: 99 }, (_, index) => contact(`other-${index}`, email)),
        ],
        2,
      ),
    )
    .mockResolvedValueOnce(resultPage([contact(alan.id, email)], 2))
    .mockResolvedValueOnce(resultPage([other, { ...ada, lockedOut: true }], 2))
    .mockResolvedValueOnce(resultPage([{ ...alan, lockedOut: true }], 2))
    .mockResolvedValueOnce(page([contact(alan.id, email)]));

  const result = await fetchLockedUsers(query);

  expect(result).toMatchObject({
    number: 1,
    totalElements: 2,
    totalPages: 2,
    content: [{ id: alan.id, email, lockedOut: true }],
  });
  expect(get).toHaveBeenNthCalledWith(
    3,
    '/users',
    expect.objectContaining({
      params: expect.objectContaining({ lockedOut: true, firstName: 'A', page: 0, id: undefined }),
    }),
  );
  expect(get).toHaveBeenNthCalledWith(
    4,
    '/users',
    expect.objectContaining({
      params: expect.objectContaining({ lockedOut: true, firstName: 'A', page: 1, id: undefined }),
    }),
  );
});

describe('fetchUsers', () => {
  it('pages all users with the status filter and joins each with its email', async () => {
    post.mockResolvedValueOnce(page([ada, alan], 42));
    get.mockResolvedValueOnce(page([contact('u1', 'ada@example.org')]));

    const result = await fetchUsers({ ...query, active: true });

    expect(post).toHaveBeenCalledWith(
      '/users/search',
      { id: undefined, active: true },
      { params: { page: 0, size: 10, sort: 'username,asc' } },
    );
    expect(result.totalElements).toBe(42);
    expect(result.content).toEqual([
      { ...ada, email: 'ada@example.org' },
      { ...alan, email: null },
    ]);
  });

  it('narrows the page to the given ids', async () => {
    post.mockResolvedValueOnce(page([alan]));
    get.mockResolvedValueOnce(page([]));

    await fetchUsers(query, ['u2']);

    expect(post).toHaveBeenCalledWith(
      '/users/search',
      { id: ['u2'], active: undefined },
      expect.anything(),
    );
  });

  it('skips paging when the search matched nobody', async () => {
    const result = await fetchUsers(query, []);

    expect(post).not.toHaveBeenCalled();
    expect(result).toMatchObject({ content: [], totalElements: 0 });
  });
});

describe('findMatchingUserIds', () => {
  it('merges matches on username, first name, last name and email', async () => {
    const shared = { ...ada, id: 'u5' };
    get.mockImplementation(async (url, config) => {
      const params = (config?.params ?? {}) as Record<string, unknown>;
      if (url === '/userContactDetails') return page([contact('u4', 'a@t.org')]);
      if (params.username) return page([ada, shared]);
      if (params.firstName) return page([alan, shared]);
      if (params.lastName) return page([{ ...ada, id: 'u3' }]);
      return page([]);
    });

    const ids = await findMatchingUserIds('a');

    expect(ids).toHaveLength(5);
    expect(ids).toEqual(expect.arrayContaining(['u1', 'u2', 'u3', 'u4', 'u5']));
  });

  it('also matches a full name across the first and last name', async () => {
    get.mockResolvedValue(page([]));

    await findMatchingUserIds('Ada Lovelace');

    expect(get).toHaveBeenCalledWith(
      '/users',
      expect.objectContaining({
        params: expect.objectContaining({ firstName: 'Ada', lastName: 'Lovelace' }),
      }),
    );
  });
});

const newUser = { ...EMPTY_USER_FORM, username: ' ada ', firstName: 'Ada', lastName: 'Lovelace' };

describe('createUser', () => {
  it('never cleans up an old user draft under another session', async () => {
    useLoginData
      .getState()
      .setLoginData({ referenceDataUserId: 'ada', username: 'ada', accessToken: 'token' });
    put.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [] } });
    remove.mockResolvedValueOnce({});
    let refuse = () => {};
    put.mockReturnValueOnce(
      new Promise((_, reject) => {
        refuse = () => reject(new Error('failed'));
      }),
    );
    const saving = createUser(newUser);
    await new Promise((resolve) => setTimeout(resolve, 0));
    useLoginData
      .getState()
      .setLoginData({ referenceDataUserId: 'alan', username: 'alan', accessToken: 'other' });
    refuse();
    await expect(saving).rejects.toBeInstanceOf(SessionEndedError);
    expect(remove).not.toHaveBeenCalled();
  });

  it('creates the user, then its contact details and sign-in account', async () => {
    put.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [] } });
    put.mockResolvedValueOnce({ data: {} });
    post.mockResolvedValueOnce({ data: {} });

    await createUser(newUser);

    expect(put).toHaveBeenNthCalledWith(1, '/users', expect.objectContaining({ username: 'ada' }));
    expect(put).toHaveBeenNthCalledWith(2, '/userContactDetails/u1', expect.anything());
    expect(post).toHaveBeenCalledWith('/users/auth', { id: 'u1', username: 'ada', enabled: true });
    expect(remove).not.toHaveBeenCalled();
  });

  it('removes the half-created user when the account cannot be created', async () => {
    const failure = new Error('username taken');
    put.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [] } });
    put.mockResolvedValue({ data: {} });
    post.mockRejectedValueOnce(failure);
    remove.mockResolvedValueOnce({ data: {} });

    await expect(createUser(newUser)).rejects.toBe(failure);
    expect(remove).toHaveBeenCalledWith('/users/u1');
  });

  it('only removes the user when its contact details were never saved', async () => {
    put.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [] } });
    put.mockRejectedValueOnce(new Error('email taken'));
    remove.mockResolvedValueOnce({ data: {} });

    await expect(createUser(newUser)).rejects.toThrow('email taken');

    expect(put).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith('/users/u1');
  });
});

describe('fetchUserDetails', () => {
  it('treats missing contact details and account as none', async () => {
    const notFound = Object.assign(new Error('not found'), {
      isAxiosError: true,
      response: { status: 404 },
    });
    get.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [] } });
    get.mockRejectedValueOnce(notFound);
    get.mockRejectedValueOnce(notFound);

    await expect(fetchUserDetails('u1')).resolves.toEqual({
      user: { ...ada, roleAssignments: [] },
      contact: null,
      auth: null,
    });
  });
});

describe('updateUser', () => {
  const details = { user: { ...ada, roleAssignments: [] }, contact: null, auth: null };

  const supervision = { roleId: 'r1', programId: 'p1' };
  const fulfillment = { roleId: 'r2', warehouseId: 'w1' };

  it('saves the form onto a fresh copy of the user, so changes made meanwhile survive', async () => {
    const fresh = { ...ada, lastName: 'Byron', roleAssignments: [fulfillment] };
    get.mockResolvedValueOnce({ data: fresh });
    put.mockResolvedValue({ data: {} });
    post.mockResolvedValue({ data: {} });

    await updateUser(details, { ...newUser, username: 'ada', lastName: 'King' });

    expect(get).toHaveBeenCalledWith('/users/u1');
    expect(put).toHaveBeenCalledWith(
      '/users',
      expect.objectContaining({ id: 'u1', lastName: 'King', roleAssignments: [fulfillment] }),
    );
  });

  it('removes home facility roles from the fresh roles', async () => {
    get.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [supervision, fulfillment] } });
    put.mockResolvedValue({ data: {} });
    post.mockResolvedValue({ data: {} });

    await updateUser(details, {
      ...newUser,
      homeFacilityId: 'f2',
      removeHomeFacilityRoles: true,
    });

    expect(put).toHaveBeenCalledWith(
      '/users',
      expect.objectContaining({ roleAssignments: [fulfillment] }),
    );
  });

  it('saves nothing when the user cannot be read', async () => {
    get.mockRejectedValueOnce(new Error('offline'));

    await expect(updateUser(details, newUser)).rejects.toThrow('offline');
    expect(put).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('stops at the first rejected write', async () => {
    get.mockResolvedValueOnce({ data: details.user });
    put.mockResolvedValueOnce({ data: {} });
    put.mockRejectedValueOnce(new Error('email taken'));

    await expect(updateUser(details, newUser)).rejects.toThrow('email taken');
    expect(put).toHaveBeenCalledTimes(2);
    expect(post).not.toHaveBeenCalled();
  });
});

describe('passwords', () => {
  it('sets a typed password for the username', async () => {
    post.mockResolvedValueOnce({ data: {} });
    await setUserPassword('ada', 'secret123');
    expect(post).toHaveBeenCalledWith('/users/auth/passwordReset', {
      username: 'ada',
      newPassword: 'secret123',
    });
  });

  it('sends the reset link to the address as a query parameter', async () => {
    post.mockResolvedValueOnce({ data: {} });
    await sendPasswordResetEmail('ada@example.org');
    expect(post).toHaveBeenCalledWith('/users/auth/forgotPassword', undefined, {
      params: { email: 'ada@example.org' },
    });
  });
});

describe('updateUserRoles', () => {
  it('saves only the remaining assignments after removing selected roles in bulk', async () => {
    const north = { roleId: 'warehouse', warehouseId: 'north' };
    const south = { roleId: 'warehouse', warehouseId: 'south' };
    const report = { roleId: 'report' };
    const assignments = [north, south, report];
    const { result } = renderHook(() => useRoleDraft(assignments));
    act(() =>
      result.current.removeSelected(new Set([assignmentKey(north), assignmentKey(report)])),
    );
    get.mockResolvedValueOnce({ data: { ...ada, roleAssignments: assignments } });
    put.mockResolvedValueOnce({ data: { ...ada, roleAssignments: [south] } });
    await updateUserRoles(ada.id, result.current.draft);
    expect(put).toHaveBeenCalledExactlyOnceWith('/users', { ...ada, roleAssignments: [south] });
  });

  it('saves the fresh user with only the new roles changed, and touches nothing else', async () => {
    const fresh = { ...ada, homeFacilityId: 'f1', active: false, roleAssignments: [] };
    get.mockResolvedValueOnce({ data: fresh });
    put.mockResolvedValueOnce({ data: { ...fresh, roleAssignments: [{ roleId: 'r' }] } });

    const saved = await updateUserRoles('u1', [
      { roleId: 'r', programId: null, supervisoryNodeId: undefined },
    ]);

    expect(get).toHaveBeenCalledWith('/users/u1');
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('/users', { ...fresh, roleAssignments: [{ roleId: 'r' }] });
    expect(post).not.toHaveBeenCalled();
    expect(saved.roleAssignments).toEqual([{ roleId: 'r' }]);
  });

  it('saves nothing when the user cannot be read', async () => {
    get.mockRejectedValueOnce(new Error('offline'));

    await expect(updateUserRoles('u1', [])).rejects.toThrow('offline');
    expect(put).not.toHaveBeenCalled();
  });
});
