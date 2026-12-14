import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { rolesOptions } from '@/features/reference-data/api/queries';
import {
  RoleAssignmentsTable,
  RoleAssignmentsTableSkeleton,
} from '@/features/users/components/role-assignments-table';
import {
  assignmentKey,
  ROLE_TABS,
  type RoleRow,
  type RoleTab,
} from '@/features/users/lib/role-assignments';

const [supervision, fulfillment, reports] = ROLE_TABS;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'cimode', keySeparator: false, nsSeparator: false });
});

const row: RoleRow = {
  id: 'r1',
  assignment: { roleId: 'r1' },
  role: 'Report Viewer',
  program: undefined,
  node: undefined,
  nodeFacility: undefined,
  facility: undefined,
  isHomeFacility: false,
  isIgnored: false,
  isUnsaved: false,
};

function renderTable(
  rows: RoleRow[],
  editable: boolean,
  tab: RoleTab = reports,
  failed = false,
  cards = false,
) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(rolesOptions().queryKey, [
    {
      id: 'r1',
      name: 'Report Viewer',
      rights: [{ id: 'x1', name: 'REPORTS_VIEW', type: 'REPORTS' }],
    },
  ]);
  const onRemove = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <RoleAssignmentsTable
        cards={cards}
        onAdd={editable ? vi.fn() : undefined}
        onRemove={editable ? onRemove : undefined}
        onSearchChange={vi.fn()}
        rows={rows}
        search={{}}
        status={{ nodes: failed ? 'failed' : 'ready', facilities: failed ? 'failed' : 'ready' }}
        tab={tab}
      />
    </QueryClientProvider>,
  );
  return { onRemove };
}

describe('RoleAssignmentsTable', () => {
  it('keeps a failed node lookup visibly distinct from an empty cell', () => {
    renderTable([row], false, supervision, true);
    const node = screen.getAllByRole('cell')[1];
    expect(within(node).getByText('users.roles.unknown')).toBeVisible();
  });

  it("shows a role's rights from the button beside its name, without a dialog", async () => {
    renderTable([row], false);
    expect(screen.queryByRole('button', { name: 'Report Viewer' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'role-rights.title' }));

    const popover = await screen.findByRole('dialog');
    expect(within(popover).getByText('role-rights.title')).toBeInTheDocument();
    expect(within(popover).getByText('Reports View')).toBeInTheDocument();
  });

  it('offers no row actions for roles that are shown, not edited', () => {
    renderTable([row], false);

    expect(screen.queryByRole('button', { name: /users.roles.remove-role/ })).toBeNull();
  });

  it('heads a Reports card with the role, its rights and Unsaved, and removes it at once', async () => {
    const unsaved = { ...row, isUnsaved: true };
    const { onRemove } = renderTable([unsaved], true, reports, false, true);
    const card = screen.getByRole('listitem');

    expect(within(card).getByText('Report Viewer')).toBeVisible();
    expect(within(card).getByText('users.roles.unsaved')).toBeVisible();
    expect(within(card).getByRole('button', { name: 'role-rights.title' })).toBeVisible();

    await userEvent.click(within(card).getByRole('button', { name: /users.roles.remove-role/ }));
    expect(onRemove).toHaveBeenCalledWith(unsaved);
  });

  it('stages only the checked warehouse assignment while a role filter is active', async () => {
    const warehouses = [
      { roleId: 'r1', warehouseId: 'north' },
      { roleId: 'r1', warehouseId: 'south' },
      { roleId: 'r2', warehouseId: 'same-name' },
    ];
    const rows = warehouses.map((assignment) => ({
      ...row,
      id: assignmentKey(assignment),
      assignment,
      facility: assignment.warehouseId,
    }));
    const onRemoveSelected = vi.fn();
    const search = { roleId: 'r1' };
    const actions = { onRemoveSelected };
    const queryClient = new QueryClient();
    queryClient.setQueryData(rolesOptions().queryKey, []);
    render(
      <QueryClientProvider client={queryClient}>
        <RoleAssignmentsTable
          cards={false}
          onSearchChange={vi.fn()}
          rows={rows}
          search={search}
          status={{ nodes: 'ready', facilities: 'ready' }}
          tab={fulfillment}
          {...actions}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText('same-name')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /south/ }));
    await userEvent.click(screen.getByRole('button', { name: 'users.roles.delete-selected' }));
    expect(onRemoveSelected).not.toHaveBeenCalled();
    const confirmation = await screen.findByRole('alertdialog');
    await userEvent.click(
      within(confirmation).getByRole('button', { name: 'users.roles.delete-selected' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'role-types.fulfillment' })).toHaveFocus(),
    );
    expect(onRemoveSelected).toHaveBeenCalledExactlyOnceWith(
      new Set([assignmentKey(warehouses[1])]),
    );
  });

  it('lists the program and the node before the role', () => {
    renderTable(
      [{ ...row, program: 'Family Planning', node: 'FP approval point' }],
      false,
      supervision,
    );

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'users.roles.column.program',
      'users.roles.column.node',
      'users.roles.column.role',
    ]);
  });

  it('lists only the role on tabs with nothing else to show, as legacy does', () => {
    renderTable([row], false);

    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'users.roles.column.role',
    ]);
  });

  it('keeps the actions column while loading when roles can be removed, so nothing shifts', () => {
    render(
      <RoleAssignmentsTableSkeleton cards={false} onRemove={vi.fn()} search={{}} tab={reports} />,
    );

    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
  });

  it('removes an edited role with its trash button at once', async () => {
    const { onRemove } = renderTable([row], true);

    await userEvent.click(screen.getByRole('button', { name: /users.roles.remove-role/ }));

    expect(onRemove).toHaveBeenCalledWith(row);
  });

  it('points to an administrator, not an Add button, when a shown tab is empty', () => {
    renderTable([], false);

    expect(screen.getByText('users.roles.empty-read-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'users.roles.add' })).toBeNull();
  });
});
