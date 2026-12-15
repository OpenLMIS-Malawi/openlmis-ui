import { useStore } from '@tanstack/react-form';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createInstance } from 'i18next';
import { useMemo, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RequisitionGridView } from '@/features/requisitions/components/requisition-grid';
import { useRequisitionForm } from '@/features/requisitions/hooks/use-requisition-form';
import { calculateLine, calculateTotals } from '@/features/requisitions/lib/calculations';
import { applyRequisitionDraft, canSkipLine } from '@/features/requisitions/lib/draft';
import { column, line, product, record } from '@/features/requisitions/lib/fixtures/builders';
import { buildLines } from '@/features/requisitions/lib/lines';
import type { GridSearch } from '@/features/requisitions/lib/requisition-grid-types';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';
import { validateRequisition } from '@/features/requisitions/lib/validation';
import { IsolatingICU } from '@/lib/isolate-values';
import type { SearchChange } from '@/lib/table-search';

const products = Array.from({ length: 12 }, (_, index) =>
  product({
    id: `p${index}`,
    productCode: `P${index}`,
    fullProductName: `Medicine ${index}`,
    dispensable: { displayUnit: 'Tablet' },
    programs: [
      {
        programId: 'program',
        fullSupply: true,
        pricePerPack: 2,
        orderableCategoryDisplayName: 'Category A',
      },
    ],
  }),
);
const requisition: RequisitionRecord = {
  ...record({
    template: {
      columnsMap: Object.fromEntries(
        ['orderable.fullProductName', 'totalLossesAndAdjustments', 'totalCost'].map((name, i) => [
          name,
          column(name, i),
        ]),
      ),
    },
    stockAdjustmentReasons: [
      { id: 'hidden', name: 'Historical Reason', reasonType: 'CREDIT', hidden: true },
    ],
  }),
  id: 'record',
  facility: { id: 'facility' },
  processingPeriod: { id: 'period' },
  requisitionLineItems: products.map((p, i) => ({
    ...line({
      id: `l${i}`,
      requestedQuantity: 10,
      stockAdjustments: [{ reasonId: 'hidden', quantity: 3 }],
    }),
    orderable: { id: p.id, versionNumber: 1 },
    approvedProduct: { id: 'approved', versionNumber: 1 },
  })),
};
const currency = {
  currencyCode: 'USD',
  currencySymbol: '$',
  currencySymbolSide: 'left' as const,
  currencyDecimalPlaces: 2,
  groupingSize: 3,
  groupingSeparator: ',',
  decimalSeparator: '.',
};
function Harness({
  initial = {},
  stockBased = false,
  value = requisition,
  tab = 'fullSupply',
  supplyingStock = false,
  editable = false,
  skippedFilter = editable,
  productFilter = true,
  deferSearch = false,
  pending = false,
}: {
  initial?: GridSearch;
  stockBased?: boolean;
  value?: RequisitionRecord;
  tab?: 'fullSupply' | 'nonFullSupply';
  supplyingStock?: boolean;
  editable?: boolean;
  skippedFilter?: boolean;
  productFilter?: boolean;
  deferSearch?: boolean;
  pending?: boolean;
}) {
  const [search, setSearch] = useState<GridSearch>(initial);
  const update: SearchChange<GridSearch> = (change) => {
    const apply = () =>
      setSearch((previous) => ({
        ...previous,
        ...(typeof change === 'function' ? change(previous) : change),
      }));
    if (deferSearch) window.setTimeout(apply);
    else apply();
  };
  const current = useMemo(
    () =>
      stockBased
        ? { ...value, template: { ...value.template, populateStockOnHandFromStockCards: true } }
        : value,
    [stockBased, value],
  );
  const hydrated =
    tab === 'nonFullSupply'
      ? products.map((p) => ({
          ...p,
          programs: p.programs?.map((entry) => ({ ...entry, fullSupply: false })),
        }))
      : products;
  const editor = useRequisitionForm(current);
  const draft = useStore(editor.form.store, (state) => state.values.draft);
  const [unit, setUnit] = useState<'DOSES' | 'PACKS'>('DOSES');
  const draftRecord = editable ? applyRequisitionDraft(current, draft) : current;
  const models = buildLines(draftRecord, hydrated, []).map((model) => ({
    ...model,
    line: calculateLine(model, current, 1),
    canSkip: canSkipLine(calculateLine(model, current, 1), current.template, {
      tab,
      status: current.status,
      emergency: current.emergency,
    }),
  }));
  return (
    <RequisitionGridView
      record={current}
      editing={
        editable || skippedFilter || productFilter
          ? {
              editor,
              editable,
              pending,
              editableColumns: editable
                ? ['requestedQuantity', 'totalStockoutDays', 'totalLossesAndAdjustments']
                : [],
              skipLines: editable,
              skippedFilter,
              productFilter,
              addFullSupplyProduct: false,
              addNonFullSupplyProduct: editable,
            }
          : undefined
      }
      models={models}
      errors={
        editable
          ? validateRequisition(current, models, { monthsInPeriod: 1 }, draft.lines).lines
          : undefined
      }
      totals={calculateTotals(models)}
      currency={currency}
      tab={tab}
      search={search}
      onSearchChange={update}
      onAdjustments={(id) => update({ adjustments: id })}
      onCloseAdjustments={() => update({ adjustments: undefined })}
      unit={unit}
      setUnit={setUnit}
      canSwitch={editable}
      supplyingStock={supplyingStock}
    />
  );
}
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function chooseSkip(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: 'requisitions.edit.skip-lines' }));
  await user.click(screen.getByRole('menuitem', { name: `requisitions.edit.${name}` }));
}

it.each([1000, 390])(
  'keeps category headings on later pages and totals across all products at width %s',
  async (width) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.getByText('Category A')).toBeInTheDocument();
    if (width >= 672)
      expect(screen.getByText('Medicine 0 (10)', { exact: true })).toBeInTheDocument();
    if (width >= 672) expect(screen.getAllByText('$24.00')).toHaveLength(1);
    if (width >= 672)
      expect(within(screen.getByRole('table')).getByText('$24.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next Page' }));
    expect(screen.getByText('Category A')).toBeInTheDocument();
    expect(screen.getByText(/Medicine 8/)).toBeInTheDocument();
    expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next Page' })).toBeDisabled();
    if (width >= 672) expect(screen.getAllByText('$24.00')).toHaveLength(1);
    if (width >= 672)
      expect(within(screen.getByRole('table')).getByText('$24.00')).toBeInTheDocument();
  },
);
it('opens adjustments from the URL state using hidden snapshot reasons and read-only quantities', async () => {
  render(<Harness initial={{ adjustments: 'l0' }} />);
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText('Historical Reason')).toBeInTheDocument();
  expect(within(dialog).getAllByText('3').length).toBeGreaterThan(0);
});

it('keeps stock-based adjustments as plain values even with a directly linked dialog', () => {
  render(<Harness initial={{ adjustments: 'l0' }} stockBased />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: /^totalLossesAndAdjustments:/ }),
  ).not.toBeInTheDocument();
});

const withSkipped: RequisitionRecord = {
  ...requisition,
  template: {
    columnsMap: {
      ...requisition.template.columnsMap,
      skipped: column('skipped', 4, { option: { optionName: 'hideSkippedLineItems' } }),
    },
  },
  requisitionLineItems: requisition.requisitionLineItems.map((item) => ({
    ...item,
    skipped: true,
  })),
};
it('lands on the clicked page when the router applies paging after a newly skipped line', async () => {
  const user = userEvent.setup();
  render(
    <Harness
      value={{
        ...withSkipped,
        requisitionLineItems: requisition.requisitionLineItems.map((item, index) => ({
          ...item,
          skipped: index === 0,
        })),
      }}
      editable
      deferSearch
      initial={{ detailSize: 1, detailPage: 11 }}
    />,
  );
  await user.click(screen.getByRole('checkbox', { name: 'skipped: Medicine 9 (10) (P9)' }));
  await user.click(screen.getByRole('button', { name: 'First Page' }));
  expect(await screen.findByText('Medicine 1 (10)')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'First Page' })).toBeDisabled();
});
it('keeps a newly skipped line visible when a filter change on page 2 resets the page', async () => {
  const user = userEvent.setup();
  render(
    <Harness
      value={{
        ...withSkipped,
        requisitionLineItems: requisition.requisitionLineItems.map((item, index) => ({
          ...item,
          skipped: index === 0,
        })),
      }}
      editable
      initial={{ detailPage: 2 }}
    />,
  );
  await user.click(screen.getByRole('checkbox', { name: 'skipped: Medicine 9 (10) (P9)' }));
  await user.click(screen.getByRole('button', { name: 'Filters' }));
  await user.type(screen.getByRole('textbox'), 'Medicine 9');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Previous Page' })).toBeDisabled());
  expect(screen.getByText('Medicine 9 (10)')).toBeInTheDocument();
});
it('keeps template-hidden lines hidden and newly skipped lines visible until a refresh', async () => {
  const user = userEvent.setup();
  render(
    <Harness
      value={{
        ...withSkipped,
        requisitionLineItems: requisition.requisitionLineItems.map((item, index) => ({
          ...item,
          skipped: index === 0,
        })),
      }}
      editable
    />,
  );
  expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'skipped: Medicine 1 (10) (P1)' }));
  expect(screen.getByText('Medicine 1 (10)')).toBeInTheDocument();
  const show = screen.getByRole('checkbox', { name: 'requisitions.requisition.show-skipped' });
  expect(show).toBeChecked();
  await user.click(show);
  expect(screen.queryByText('Medicine 1 (10)')).not.toBeInTheDocument();
  await user.click(show);
  expect(screen.getByText('Medicine 1 (10)')).toBeInTheDocument();
  expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next Page' }));
  await user.click(screen.getByRole('button', { name: 'Previous Page' }));
  expect(screen.queryByText('Medicine 1 (10)')).not.toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: 'skipped: Medicine 2 (10) (P2)' }));
  act(() => {
    document.dispatchEvent(
      new CustomEvent('requisition-lines-refresh', { detail: { requisitionId: requisition.id } }),
    );
  });
  expect(screen.queryByText('Medicine 2 (10)')).not.toBeInTheDocument();
  await chooseSkip(user, 'skip-none');
  expect(screen.queryByText('Medicine 2 (10)')).not.toBeInTheDocument();
  expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
});
it.each([
  ['full supply viewer', 'fullSupply', false],
  ['non-full supply editor', 'nonFullSupply', true],
] as const)(
  'offers no product search to a %s and ignores a linked one',
  (_, tab, productFilter) => {
    render(
      <Harness
        tab={tab}
        productFilter={productFilter}
        editable={productFilter}
        initial={{ product: 'absent' }}
      />,
    );
    expect(screen.queryByRole('button', { name: /Filters/ })).not.toBeInTheDocument();
    expect(screen.getByText(/^Medicine 0/)).toBeInTheDocument();
  },
);
it('does not hide skipped non-full-supply products', () => {
  render(<Harness value={withSkipped} tab="nonFullSupply" />);
  expect(screen.getByText(/^Medicine 0/)).toBeInTheDocument();
  expect(
    screen.queryByRole('checkbox', { name: 'requisitions.requisition.show-skipped' }),
  ).not.toBeInTheDocument();
});
it.each([false, true])(
  'hides skipped full-supply products even with a hidden skip column, emergency=%s',
  (emergency) => {
    render(
      <Harness
        value={{
          ...withSkipped,
          emergency,
          template: {
            columnsMap: {
              ...withSkipped.template.columnsMap,
              skipped: column('skipped', 4, {
                isDisplayed: false,
                option: { optionName: 'hideSkippedLineItems' },
              }),
            },
          },
        }}
      />,
    );
    expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('checkbox', { name: 'requisitions.requisition.show-skipped' }),
    ).not.toBeInTheDocument();
  },
);
it('shows only the access banner when supplying stock access is denied', () => {
  render(
    <Harness
      supplyingStock
      value={{
        ...requisition,
        supplyingFacilityAccessDenied: true,
        supplyingFacilities: [{ id: 'supplier', name: 'Supplier Name' }],
        template: {
          columnsMap: {
            ...requisition.template.columnsMap,
            supplyingFacilityStockOnHand: column('supplyingFacilityStockOnHand', 5),
          },
        },
      }}
    />,
  );
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText(/Supplier Name/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole('columnheader', { name: 'supplyingFacilityStockOnHand' }),
  ).not.toBeInTheDocument();
});

it('pins skip, code and product at cumulative measured widths in header and body', () => {
  vi.spyOn(HTMLTableCellElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 120.5,
  } as DOMRect);
  const columns = [
    'skipped',
    'orderable.productCode',
    'orderable.fullProductName',
    'requestedQuantity',
  ];
  render(
    <Harness
      value={{
        ...requisition,
        template: {
          columnsMap: Object.fromEntries(columns.map((name, i) => [name, column(name, i)])),
        },
      }}
    />,
  );
  const offsets = columns.map(
    (name) => screen.getByRole('columnheader', { name }).style.insetInlineStart,
  );
  expect(offsets).toEqual(['0', '120.5px', '241px', '']);
  expect(screen.getByText('P0').closest('td')?.style.insetInlineStart).toBe('120.5px');
  expect(
    screen.getByText('Medicine 0 (10)', { exact: true }).closest('td')?.style.insetInlineStart,
  ).toBe('241px');
});

it('opens adjustments through a name that includes the visible quantity and product', async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(
    screen.getByRole('button', { name: 'totalLossesAndAdjustments: 3, Medicine 0 (10)' }),
  );
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});
it.each([
  [1000, false],
  [390, false],
  [1000, true],
  [390, true],
] as const)('labels shortfall beyond colour at width %s, editing=%s', (width, editable) => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  render(
    <Harness
      editable={editable}
      supplyingStock
      value={{
        ...requisition,
        status: 'IN_APPROVAL',
        supplyingFacilities: [{ id: 'supplier' }],
        template: {
          columnsMap: {
            ...requisition.template.columnsMap,
            supplyingFacilityStockOnHand: column('supplyingFacilityStockOnHand', 5),
          },
        },
        requisitionLineItems: requisition.requisitionLineItems.slice(0, 1).map((l) => ({
          ...l,
          approvedQuantity: 5,
          supplyingFacilityStockOnHand: 2,
        })),
      }}
    />,
  );
  const warning = screen.getAllByText('requisitions.requisition.stock-shortfall');
  expect(warning).toHaveLength(1);
  if (width < 672)
    expect(warning[0]?.closest('li')?.querySelector('[class~="bg-warning/10"]')).not.toBeNull();
});

it('omits the summary row when the template has no cost column', () => {
  const { totalCost: _cost, ...columnsMap } = requisition.template.columnsMap;
  render(<Harness value={{ ...requisition, template: { columnsMap } }} />);
  expect(screen.queryByText('requisitions.requisition.total')).not.toBeInTheDocument();
});

it.each([1000, 390])(
  'keeps editable quantities across unit switches and paging at width %s',
  async (width) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    const user = userEvent.setup();
    render(
      <Harness
        editable
        initial={{ detailSize: 1 }}
        value={{
          ...requisition,
          requisitionLineItems: requisition.requisitionLineItems.slice(0, 2),
          template: {
            columnsMap: {
              ...requisition.template.columnsMap,
              requestedQuantity: column('requestedQuantity', 3, {
                source: 'USER_INPUT',
                columnDefinition: { columnType: 'NUMERIC' },
              }),
            },
          },
        }}
      />,
    );
    expect(
      screen.queryByRole('button', { name: /^requisitions.edit.remove-product-label/ }),
    ).not.toBeInTheDocument();
    const label = 'requestedQuantity: Medicine 0 (10) (P0)';
    const input = screen.getByRole('textbox', { name: label });
    await user.clear(input);
    await user.type(input, '27');
    await user.click(screen.getByRole('radio', { name: 'quantity-unit.packs' }));
    expect(screen.getByRole('textbox', { name: `${label} quantity-unit.packs` })).toHaveValue('2');
    expect(screen.getByRole('textbox', { name: `${label} quantity-unit.doses` })).toHaveValue('7');
    await user.click(screen.getByRole('button', { name: 'Next Page' }));
    await user.click(screen.getByRole('button', { name: 'Previous Page' }));
    await user.click(screen.getByRole('radio', { name: 'quantity-unit.doses' }));
    expect(screen.getByRole('textbox', { name: label })).toHaveValue('27');
  },
);

it('skips only empty lines and unskips populated lines with None or their checkbox', async () => {
  const user = userEvent.setup();
  render(
    <Harness
      editable
      value={{
        ...requisition,
        template: {
          columnsMap: {
            'orderable.fullProductName': column('orderable.fullProductName', 0),
            requestedQuantity: column('requestedQuantity', 1, {
              source: 'USER_INPUT',
              columnDefinition: { columnType: 'NUMERIC' },
            }),
            skipped: column('skipped', 2, { source: 'USER_INPUT' }),
          },
        },
        requisitionLineItems: requisition.requisitionLineItems.slice(0, 4).map((item, i) => ({
          ...item,
          requestedQuantity: i === 0 ? null : 10,
          skipped: i >= 2,
        })),
      }}
    />,
  );
  await chooseSkip(user, 'skip-all');
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 0 (10) (P0)' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 1 (10) (P1)' })).not.toBeChecked();
  await user.click(screen.getByRole('checkbox', { name: 'skipped: Medicine 2 (10) (P2)' }));
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 2 (10) (P2)' })).not.toBeChecked();
  await chooseSkip(user, 'skip-none');
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 3 (10) (P3)' })).not.toBeChecked();
});
it.each([1000, 390])('removes saved non-full supply lines instantly at width %s', async (width) => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  const user = userEvent.setup();
  render(
    <Harness
      editable
      tab="nonFullSupply"
      value={{ ...requisition, requisitionLineItems: requisition.requisitionLineItems.slice(0, 2) }}
    />,
  );
  await user.click(
    screen.getAllByRole('button', { name: 'requisitions.edit.remove-product-label' })[0],
  );
  expect(screen.queryByText(/^Medicine 0/)).not.toBeInTheDocument();
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'requisitions.edit.remove-product-label' }),
  ).toHaveFocus();
});

it('limits This Page to the current page while All includes later pages', async () => {
  const user = userEvent.setup();
  render(
    <Harness
      editable
      initial={{ detailSize: 1 }}
      value={{
        ...requisition,
        template: {
          columnsMap: {
            'orderable.fullProductName': column('orderable.fullProductName', 0),
            skipped: column('skipped', 1, { source: 'USER_INPUT' }),
          },
        },
      }}
    />,
  );
  await chooseSkip(user, 'skip-page');
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 0 (10) (P0)' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: 'Next Page' }));
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 1 (10) (P1)' })).not.toBeChecked();
  await chooseSkip(user, 'skip-all');
  expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 1 (10) (P1)' })).toBeChecked();
});

it('includes the visible total in editable adjustment button names', () => {
  render(<Harness editable />);
  expect(
    screen.getByRole('button', { name: 'totalLossesAndAdjustments: 3, Medicine 0 (10) (P0)' }),
  ).toBeInTheDocument();
});
it.each([1000, 390])(
  'retains disabled editing controls during pending actions at width %s',
  (width) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    const value = {
      ...requisition,
      template: {
        columnsMap: {
          ...requisition.template.columnsMap,
          requestedQuantity: column('requestedQuantity', 3, {
            source: 'USER_INPUT',
            columnDefinition: { columnType: 'NUMERIC' },
          }),
          skipped: column('skipped', 4, { source: 'USER_INPUT' }),
        },
      },
    };
    const { rerender } = render(<Harness editable value={value} />);
    const input = screen.getByRole('textbox', { name: 'requestedQuantity: Medicine 0 (10) (P0)' });
    rerender(<Harness editable pending value={value} />);
    expect(screen.getByRole('textbox', { name: 'requestedQuantity: Medicine 0 (10) (P0)' })).toBe(
      input,
    );
    expect(input).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'skipped: Medicine 0 (10) (P0)' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'requisitions.edit.skip-lines' })).toBeDisabled();
  },
);

it('includes the visible packs total in editable adjustment button names', async () => {
  render(<Harness editable />);
  await userEvent.click(screen.getByRole('radio', { name: 'quantity-unit.packs' }));
  expect(
    screen.getByRole('button', {
      name: 'totalLossesAndAdjustments: 0 ( +3 ), Medicine 0 (10) (P0)',
    }),
  ).toBeInTheDocument();
});

it.each([1000, 390])(
  'shows stockout-day errors only through the tooltip in the %s layout',
  async (width) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    render(
      <Harness
        editable
        value={{
          ...requisition,
          template: {
            columnsMap: {
              'orderable.fullProductName': column('orderable.fullProductName', 0),
              totalStockoutDays: column('totalStockoutDays', 1, {
                source: 'USER_INPUT',
                columnDefinition: { columnType: 'NUMERIC' },
              }),
            },
          },
          requisitionLineItems: requisition.requisitionLineItems.slice(0, 1),
        }}
      />,
    );
    const input = screen.getByRole('textbox', { name: 'totalStockoutDays: Medicine 0 (10) (P0)' });
    await userEvent.type(input, '31');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('requisitions.edit.validation.stockout-days');
    await userEvent.tab();
    fireEvent.focus(input);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'requisitions.edit.validation.stockout-days',
    );
    expect(screen.getAllByText('requisitions.edit.validation.stockout-days')).toHaveLength(2);
  },
);

it.each([true, false])(
  'hides and shows skipped lines from the toolbar, editable=%s',
  async (editable) => {
    const user = userEvent.setup();
    const value = {
      ...requisition,
      template: {
        columnsMap: {
          ...requisition.template.columnsMap,
          skipped: column('skipped', 0, { option: { optionName: 'disableSkippedLineItems' } }),
        },
      },
      requisitionLineItems: requisition.requisitionLineItems.map((item, index) => ({
        ...item,
        skipped: index === 0,
      })),
    };
    render(<Harness value={value} editable={editable} skippedFilter />);
    expect(screen.getByText('Medicine 0 (10)')).toBeInTheDocument();
    const skipped = screen.getByRole('checkbox', { name: 'requisitions.requisition.show-skipped' });
    expect(skipped).toBeChecked();
    await user.click(skipped);
    expect(screen.queryByText('Medicine 0 (10)')).not.toBeInTheDocument();
    await user.click(skipped);
    expect(screen.getByText('Medicine 0 (10)')).toBeInTheDocument();
  },
);

it.each([1000, 390])('interpolates product removal labels in Arabic at width %s', async (width) => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
  const i18n = createInstance();
  await i18n.use(IsolatingICU).init({
    lng: 'ar',
    keySeparator: false,
    nsSeparator: false,
    resources: {
      ar: { translation: { 'requisitions.edit.remove-product-label': 'إزالة {product}' } },
    },
  });
  render(
    <I18nextProvider i18n={i18n}>
      <Harness editable tab="nonFullSupply" />
    </I18nextProvider>,
  );
  expect(screen.getByRole('button', { name: 'إزالة ⁨Medicine 0 (10)⁩' })).toBeInTheDocument();
});

it.each([1000, 390])(
  'reveals an offscreen line when validation requests focus at width %s',
  async (width) => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(48);
    render(
      <Harness
        editable
        initial={{ detailSize: 100 }}
        value={{
          ...requisition,
          template: {
            columnsMap: {
              ...requisition.template.columnsMap,
              requestedQuantity: column('requestedQuantity', 3, { source: 'USER_INPUT' }),
            },
          },
          requisitionLineItems: Array.from({ length: 100 }, (_, index) => ({
            ...requisition.requisitionLineItems[0],
            id: `virtual-${index}`,
          })),
        }}
      />,
    );
    const selector = '[name="quantities.virtual-99:requestedQuantity.doses"]';
    expect(document.querySelector(selector)).toBeNull();
    fireEvent(
      document,
      new CustomEvent('requisition-line-focus', {
        detail: { requisitionId: requisition.id, lineId: 'virtual-99' },
      }),
    );
    const target = document.querySelector<HTMLInputElement>(selector);
    expect(target).toBeInTheDocument();
    if (!target) throw new Error('Validation target was not rendered');
    await userEvent.click(target);
    expect(target).toHaveFocus();
  },
);

it('exposes the complete product name when a table cell is clamped', () => {
  render(<Harness />);
  expect(screen.getByText('Medicine 0 (10)')).toHaveAttribute('title', 'Medicine 0 (10)');
});

it('keeps column widths stable across quantity keystrokes', async () => {
  const context = { font: '', measureText: (text: string) => ({ width: text.length * 8 }) };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
  const value = {
    ...requisition,
    template: {
      ...requisition.template,
      columnsMap: {
        ...requisition.template.columnsMap,
        requestedQuantity: column('requestedQuantity', 3),
      },
    },
  };
  render(<Harness value={value} editable />);
  const widths = () =>
    [...screen.getByRole('table').querySelectorAll('col')].map((col) => col.getAttribute('style'));
  const before = widths();
  const input = screen.getAllByRole('textbox')[0];
  await userEvent.clear(input);
  await userEvent.type(input, '123456789');
  expect(widths()).toEqual(before);
});

it('measures product display units when sizing the UoI column', () => {
  const measureText = vi.fn((text: string) => ({ width: text.length * 8 }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    font: '',
    measureText,
  } as never);
  render(
    <Harness
      value={{
        ...requisition,
        template: {
          columnsMap: {
            'orderable.dispensable.displayUnit': column('orderable.dispensable.displayUnit', 0, {
              label: 'UoI',
            }),
          },
        },
      }}
    />,
  );
  expect(measureText).toHaveBeenCalledWith('Tablet');
});
