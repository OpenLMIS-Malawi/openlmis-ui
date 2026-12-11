import { expect, it } from 'vitest';
import { requisitionCapabilities } from '@/features/requisitions/lib/capabilities';
import { column } from '@/features/requisitions/lib/fixtures/builders';

const context: Parameters<typeof requisitionCapabilities>[0] = {
  status: 'INITIATED',
  emergency: false,
  template: {
    columnsMap: {
      requestedQuantity: column('requestedQuantity', 1, { source: 'USER_INPUT' }),
      skipped: column('skipped', 0, {
        source: 'USER_INPUT',
        option: { optionName: 'hideSkippedLineItems' },
      }),
    },
  },
  program: { id: 'program', periodsSkippable: true, showNonFullSupplyTab: true },
  grants: ['REQUISITION_CREATE', 'REQUISITION_DELETE'],
  approvalNodes: ['node1'],
  currentNodeId: 'node1',
};
const policy = (overrides: Partial<Parameters<typeof requisitionCapabilities>[0]> = {}) =>
  requisitionCapabilities({ ...context, ...overrides });

it('ships creator, authorizer and approver editing including patients templates', () => {
  expect(requisitionCapabilities(context)).toMatchObject({
    editable: true,
    actions: ['sync', 'submit', 'delete', 'skip', 'print'],
    comments: true,
  });
  expect(
    requisitionCapabilities({ ...context, status: 'SUBMITTED', grants: ['REQUISITION_AUTHORIZE'] }),
  ).toMatchObject({ editable: true, actions: ['sync', 'authorize', 'print'] });
  expect(requisitionCapabilities({ ...context, status: 'AUTHORIZED' })).toMatchObject({
    editable: true,
    actions: ['sync', 'approve', 'reject', 'print'],
  });
  expect(
    requisitionCapabilities({
      ...context,
      template: { ...context.template, patientsTabEnabled: true },
    }),
  ).toMatchObject({
    editable: true,
    patientsEditable: true,
    actions: ['sync', 'submit', 'delete', 'skip', 'print'],
  });
});
it('allows whole-record skip without a skip column and comments for an initiated authorizer', () => {
  expect(policy({ template: { columnsMap: {} } }).actions).toContain('skip');
  expect(requisitionCapabilities({ ...context, grants: ['REQUISITION_AUTHORIZE'] })).toMatchObject({
    editable: false,
    comments: true,
    actions: ['print'],
  });
});
it.each(['INITIATED', 'REJECTED'])(
  'allows creators in %s and honors skip authorization',
  (status) => {
    expect(
      policy({ status: status as Parameters<typeof requisitionCapabilities>[0]['status'] }),
    ).toMatchObject({
      editable: true,
      editableColumns: ['requestedQuantity', 'skipped'],
      addFullSupplyProduct: true,
      addNonFullSupplyProduct: true,
      skipLines: true,
    });
    expect(
      policy({
        status: status as Parameters<typeof requisitionCapabilities>[0]['status'],
        program: { ...context.program, skipAuthorization: true },
      }).actions,
    ).toContain('submitAndAuthorize');
  },
);
it('allows authorizers only on submitted and makes final statuses read-only', () => {
  expect(policy({ status: 'SUBMITTED' }).editable).toBe(false);
  expect(
    policy({ status: 'SUBMITTED', grants: ['REQUISITION_AUTHORIZE', 'REQUISITION_DELETE'] })
      .actions,
  ).toEqual(['sync', 'authorize', 'delete', 'print']);
  for (const status of ['APPROVED', 'RELEASED', 'RELEASED_WITHOUT_ORDER', 'SKIPPED'] as const)
    expect(policy({ status }).editable).toBe(false);
});
it('predicts approval at the current node, independently from facility APPROVE used for Sync', () => {
  const approval = { status: 'AUTHORIZED' as const, grants: ['REQUISITION_APPROVE'] };
  expect(policy(approval)).toMatchObject({
    approver: true,
    editableColumns: ['approvedQuantity', 'remarks'],
    actions: ['sync', 'approve', 'reject', 'print'],
  });
  expect(policy({ ...approval, currentNodeId: 'node2' })).toMatchObject({
    approver: false,
    editable: false,
    actions: ['print'],
  });
  expect(policy({ ...approval, grants: [] }).actions).toEqual([
    'sync',
    'approve',
    'reject',
    'print',
  ]);
  expect(policy({ ...approval, isSplit: true }).actions).not.toContain('reject');
  expect(
    policy({ ...approval, program: { id: 'program', name: 'TB Monthly' } }).editableColumns,
  ).toEqual(['approvedQuantity', 'remarks']);
});
it('limits product additions and line skipping, including approver unskip', () => {
  expect(policy({ emergency: true })).toMatchObject({
    addFullSupplyProduct: true,
    skipLines: false,
  });
  expect(policy({ template: { columnsMap: {} } })).toMatchObject({
    addFullSupplyProduct: false,
    skipLines: false,
  });
  expect(
    policy({ program: { id: 'program', showNonFullSupplyTab: false } }).addNonFullSupplyProduct,
  ).toBe(false);
  expect(policy({ status: 'IN_APPROVAL', grants: ['REQUISITION_APPROVE'] })).toMatchObject({
    skipLines: false,
    addFullSupplyProduct: false,
  });
  expect(
    policy({ status: 'IN_APPROVAL', grants: ['REQUISITION_APPROVE'], unskipWhenApproving: true }),
  ).toMatchObject({ addFullSupplyProduct: true, addNonFullSupplyProduct: false });
  expect(
    policy({
      status: 'IN_APPROVAL',
      grants: ['REQUISITION_APPROVE'],
      unskipWhenApproving: true,
      emergency: true,
    }).addFullSupplyProduct,
  ).toBe(false);
  expect(
    policy({
      status: 'IN_APPROVAL',
      grants: ['REQUISITION_APPROVE'],
      unskipWhenApproving: true,
      template: {
        columnsMap: {
          skipped: column('skipped', 0, {
            isDisplayed: false,
            option: { optionName: 'hideSkippedLineItems' },
          }),
        },
      },
    }),
  ).toMatchObject({ addFullSupplyProduct: true, skipLines: false });
  expect(
    policy({
      status: 'IN_APPROVAL',
      unskipWhenApproving: true,
      unskipSettingFailed: true,
      approvalNodes: [],
    }).addFullSupplyProduct,
  ).toBe(false);
  expect(
    policy({ status: 'IN_APPROVAL', grants: ['REQUISITION_APPROVE'], unskipWhenApproving: true })
      .skipLines,
  ).toBe(true);
  expect(
    requisitionCapabilities({
      ...context,
      status: 'IN_APPROVAL',
      grants: ['REQUISITION_APPROVE'],
      unskipWhenApproving: true,
    }).skipLines,
  ).toBe(true);
});

it('offers Show Skipped Items and product search as legacy: submitters, authorizers, or anyone when unskip is on or unread', () => {
  const viewer = { status: 'SUBMITTED' as const, grants: [] };
  expect(policy().skippedFilter).toBe(true);
  expect(policy({ ...viewer, grants: ['REQUISITION_AUTHORIZE'] }).skippedFilter).toBe(true);
  expect(policy(viewer)).toMatchObject({ skippedFilter: false, productFilter: false });
  expect(policy({ ...viewer, unskipWhenApproving: true }).productFilter).toBe(true);
  expect(policy({ emergency: true }).productFilter).toBe(true);
  expect(policy({ ...viewer, unskipWhenApproving: true }).skippedFilter).toBe(true);
  expect(policy({ ...viewer, status: 'APPROVED', unskipSettingFailed: true }).skippedFilter).toBe(
    true,
  );
  expect(policy({ emergency: true }).skippedFilter).toBe(false);
  expect(policy({ template: { columnsMap: {} } }).skippedFilter).toBe(false);
  expect(
    policy({
      template: {
        columnsMap: { skipped: column('skipped', 0, { isDisplayed: false }) },
      },
    }).skippedFilter,
  ).toBe(true);
});

it.each([false, true])(
  'uses patientsTabEnabled=%s for approval columns independently of the program name',
  (patientsTabEnabled) => {
    expect(
      policy({ status: 'AUTHORIZED', template: { columnsMap: {}, patientsTabEnabled } })
        .editableColumns,
    ).toEqual(
      patientsTabEnabled
        ? ['totalReceivedQuantity', 'numberOfPatientsOnTreatmentNextMonth', 'remarks']
        : ['approvedQuantity', 'remarks'],
    );
    expect(
      policy({
        status: 'AUTHORIZED',
        template: { columnsMap: {}, patientsTabEnabled },
        program: { id: 'program', name: 'TB Monthly' },
      }).editableColumns,
    ).toEqual(
      patientsTabEnabled
        ? ['totalReceivedQuantity', 'numberOfPatientsOnTreatmentNextMonth', 'remarks']
        : ['approvedQuantity', 'remarks'],
    );
  },
);
it.each(['INITIATED', 'SUBMITTED'] as const)(
  'excludes approval fields for the editor in %s',
  (status) => {
    expect(
      policy({
        status,
        grants: ['REQUISITION_CREATE', 'REQUISITION_AUTHORIZE'],
        template: {
          columnsMap: Object.fromEntries(
            ['requestedQuantity', 'approvedQuantity', 'remarks'].map((name) => [
              name,
              column(name, 0, { source: 'USER_INPUT' }),
            ]),
          ),
        },
      }).editableColumns,
    ).toEqual(['requestedQuantity']);
  },
);
it('denies delete on INITIATED with only CREATE', () => {
  expect(policy({ grants: ['REQUISITION_CREATE'] }).actions).not.toContain('delete');
});

it.each([
  ['INITIATED', ['REQUISITION_CREATE'], true],
  ['REJECTED', ['REQUISITION_CREATE'], true],
  ['SUBMITTED', ['REQUISITION_AUTHORIZE'], true],
  ['AUTHORIZED', ['REQUISITION_APPROVE'], false],
  ['INITIATED', ['REQUISITION_VIEW'], false],
] as const)('restricts patient editing in %s', (status, grants, patientsEditable) => {
  expect(
    policy({ status, grants, template: { ...context.template, patientsTabEnabled: true } })
      .patientsEditable,
  ).toBe(patientsEditable);
});

it('keeps calculated losses read-only for creators', () => {
  expect(
    policy({
      template: {
        columnsMap: {
          totalLossesAndAdjustments: column('totalLossesAndAdjustments', 0, {
            source: 'CALCULATED',
          }),
        },
      },
    }).editableColumns,
  ).not.toContain('totalLossesAndAdjustments');
});

it('allows non-TB In Approval workflow actions while restricting its product edits', () => {
  const approval = { status: 'IN_APPROVAL' as const, grants: ['REQUISITION_APPROVE'] };
  expect(policy(approval)).toMatchObject({
    approver: true,
    editableColumns: [],
    actions: ['sync', 'approve', 'reject', 'print'],
  });
  expect(policy({ ...approval, program: { id: 'program', code: 'tb' } }).editableColumns).toEqual([
    'approvedQuantity',
    'remarks',
  ]);
  expect(policy({ ...approval, program: { id: 'program', code: 'TB' } }).editableColumns).toEqual(
    [],
  );
  expect(policy({ ...approval, currentNodeId: 'other' }).actions).toEqual(['print']);
});

it('keeps Beginning Balance read-only for a creator or authorizer', () => {
  const template = {
    columnsMap: {
      requestedQuantity: column('requestedQuantity', 0, { source: 'USER_INPUT' }),
      beginningBalance: column('beginningBalance', 1, { source: 'USER_INPUT' }),
    },
  };
  expect(policy({ template }).editableColumns).toEqual(['requestedQuantity']);
  expect(
    policy({ template, status: 'SUBMITTED', grants: ['REQUISITION_AUTHORIZE'] }).editableColumns,
  ).toEqual(['requestedQuantity']);
});
