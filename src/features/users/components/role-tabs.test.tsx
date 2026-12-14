import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { rolesOptions } from '@/features/reference-data/api/queries';
import { RoleTabs, RoleTabsSkeleton } from '@/features/users/components/role-tabs';
import { ROLE_TABS } from '@/features/users/lib/role-assignments';

const [, fulfillment, reports] = ROLE_TABS;

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'cimode', keySeparator: false, nsSeparator: false });
});

describe('RoleTabsSkeleton', () => {
  it('holds the real tabs with the open one selected while the roles load', () => {
    render(<RoleTabsSkeleton search={{}} tab={reports} />);

    expect(screen.getAllByRole('tab')).toHaveLength(ROLE_TABS.length);
    expect(screen.getByRole('tab', { name: reports.labelKey })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

it('keeps the active role named after all matching assignments have been staged for removal', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(rolesOptions().queryKey, [
    { id: 'r1', name: 'Warehouse Officer', rights: [] },
  ]);

  render(
    <QueryClientProvider client={client}>
      <RoleTabs
        draft={[]}
        homeFacilityId={null}
        onRemoveSelected={vi.fn()}
        onSearchChange={vi.fn()}
        saved={[]}
        search={{ roleId: 'r1' }}
        tab={fulfillment}
      />
    </QueryClientProvider>,
  );

  await userEvent.click(screen.getByRole('button', { name: /filters/i }));
  expect(screen.getByRole('combobox', { name: 'users.roles.column.role' })).toHaveTextContent(
    'Warehouse Officer',
  );
});
