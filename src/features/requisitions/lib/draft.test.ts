import { expect, it } from 'vitest';
import { requisitionCapabilities } from '@/features/requisitions/lib/capabilities';
import {
  applyRequisitionDraft,
  buildRequisitionDraft,
  canRemoveLine,
  canSkipLine,
  draftForPermittedFields,
  rebaseRequisitionDraft,
} from '@/features/requisitions/lib/draft';
import { draftBaseValues, mergeRequisitionDraft } from '@/features/requisitions/lib/draft-merge';
import { column, line, record } from '@/features/requisitions/lib/fixtures/builders';
import { malawiLineDefaults } from '@/features/requisitions/lib/malawi-line-defaults';
import { parsePatients } from '@/features/requisitions/lib/patients';
import { transformRequisition } from '@/features/requisitions/lib/transform';
import type { RequisitionRecord } from '@/features/requisitions/lib/types';

function recordLine(values: Parameters<typeof line>[0] = {}) {
  return {
    ...line(values),
    orderable: { id: 'product', versionNumber: 1 },
    approvedProduct: { id: 'approved', versionNumber: 1 },
  };
}

const base = {
  ...record(),
  template: {
    columnsMap: { requestedQuantity: column('requestedQuantity', 0, { source: 'USER_INPUT' }) },
  },
  id: 'r',
  facility: { id: 'f' },
  processingPeriod: { id: 'period' },
  requisitionLineItems: [recordLine({ id: 'a' }), recordLine({ id: 'b' })],
} as RequisitionRecord;
it('applies edits, additions, removals and header values without changing the base', () => {
  const draft = buildRequisitionDraft(base);
  draft.lines.a = { requestedQuantity: '١٢' };
  draft.addedLines.push({
    ...recordLine({ id: 'c' }),
    orderable: { id: 'p', versionNumber: 1 },
    approvedProduct: { id: 'approved', versionNumber: 1 },
  });
  draft.removedLineIds.push('b');
  draft.draftStatusMessage = 'Comment';
  draft.datePhysicalStockCountCompleted = '2026-10-28';
  expect(applyRequisitionDraft(base, draft)).toMatchObject({
    draftStatusMessage: 'Comment',
    datePhysicalStockCountCompleted: '2026-10-28',
    requisitionLineItems: [{ id: 'a', requestedQuantity: 12 }, { id: 'c' }],
  });
  expect(base.requisitionLineItems).toHaveLength(2);
  expect(base.requisitionLineItems[0].requestedQuantity).toBeUndefined();
});
it('allows skip for zero and ignores boolean, hidden and calculated cells', () => {
  const template = {
    columnsMap: {
      requestedQuantity: column('requestedQuantity', 0, { source: 'USER_INPUT' }),
      skipped: column('skipped', 1, {
        source: 'USER_INPUT',
        columnDefinition: { columnType: 'BOOLEAN' },
      }),
      stockOnHand: column('stockOnHand'),
      remarks: column('remarks', 2, { source: 'USER_INPUT', isDisplayed: false }),
    },
  };
  expect(
    canSkipLine(
      recordLine({ requestedQuantity: 0, skipped: true, stockOnHand: 10, remarks: 'hidden' }),
      template,
      { tab: 'fullSupply', status: 'INITIATED' },
    ),
  ).toBe(true);
  expect(
    canSkipLine(recordLine({ requestedQuantity: 1 }), template, {
      tab: 'fullSupply',
      status: 'INITIATED',
    }),
  ).toBe(false);
});
it('treats zero in a numeric text editor as empty while retaining text content', () => {
  const template = {
    columnsMap: {
      requestedQuantity: column('requestedQuantity', 0, {
        source: 'USER_INPUT',
        columnDefinition: { columnType: 'NUMERIC' },
      }),
      requestedQuantityExplanation: column('requestedQuantityExplanation', 1, {
        source: 'USER_INPUT',
        columnDefinition: { columnType: 'TEXT' },
      }),
    },
  };
  expect(
    canSkipLine({ requestedQuantity: '٠' }, template, { tab: 'fullSupply', status: 'INITIATED' }),
  ).toBe(true);
  expect(
    canSkipLine({ requestedQuantityExplanation: '0' }, template, {
      tab: 'fullSupply',
      status: 'INITIATED',
    }),
  ).toBe(false);
});

it('starts with no overrides and rebases edits over the server response without stale fields or additions', () => {
  const original = {
    ...base,
    template: {
      columnsMap: {
        requestedQuantity: column('requestedQuantity', 0, { source: 'USER_INPUT' }),
        stockOnHand: column('stockOnHand'),
      },
    },
  };
  const draft = buildRequisitionDraft(original);
  expect(draft.lines).toEqual({});
  draft.lines.a = { requestedQuantity: '7' };
  draft.addedLines = [
    {
      ...{
        ...recordLine({ id: 'server-c', requestedQuantity: 3 }),
        orderable: { id: 'new-product', versionNumber: 1 },
      },
      orderable: { id: 'new-product', versionNumber: 1 },
    },
  ];
  draft.removedLineIds = ['b'];
  const response = {
    ...original,
    requisitionLineItems: [
      recordLine({ id: 'a', requestedQuantity: 5, stockOnHand: 20 }),
      {
        ...recordLine({ id: 'server-c', requestedQuantity: 3 }),
        orderable: { id: 'new-product', versionNumber: 1 },
      },
    ],
  };
  const rebased = rebaseRequisitionDraft(response, draft);
  expect(rebased).toMatchObject({
    lines: { a: { requestedQuantity: '7' } },
    addedLines: [],
    removedLineIds: [],
  });
  expect(applyRequisitionDraft(response, rebased).requisitionLineItems).toMatchObject([
    { id: 'a', requestedQuantity: 7, stockOnHand: 20 },
    { id: 'server-c', requestedQuantity: 3 },
  ]);
});
it('only retains changed editable values from a saved line', () => {
  const original = {
    ...base,
    template: {
      columnsMap: {
        requestedQuantity: column('requestedQuantity', 0, { source: 'USER_INPUT' }),
        stockOnHand: column('stockOnHand'),
      },
    },
    requisitionLineItems: [recordLine({ id: 'a', requestedQuantity: 5, stockOnHand: 10 })],
  };
  const draft = buildRequisitionDraft(original);
  draft.lines.a = { requestedQuantity: '5', stockOnHand: 99 };
  expect(rebaseRequisitionDraft(original, draft).lines).toEqual({});
});
it('uses only the compiled columns for skip eligibility in the current tab and status', () => {
  const template = {
    columnsMap: {
      beginningBalance: column('beginningBalance', 0, { source: 'USER_INPUT' }),
      requestedQuantity: column('requestedQuantity', 1, { source: 'USER_INPUT' }),
      remarks: column('remarks', 2, { source: 'USER_INPUT' }),
    },
  };
  const values = { beginningBalance: 5, remarks: 'approval only' };
  expect(canSkipLine(values, template, { tab: 'nonFullSupply', status: 'INITIATED' })).toBe(true);
  expect(
    canSkipLine(values, template, { tab: 'fullSupply', status: 'INITIATED', emergency: true }),
  ).toBe(true);
  expect(canSkipLine(values, template, { tab: 'nonFullSupply', status: 'AUTHORIZED' })).toBe(false);
  expect(
    canSkipLine({ beginningBalance: 5, requestedQuantity: 1 }, template, {
      tab: 'fullSupply',
      status: 'INITIATED',
      emergency: true,
    }),
  ).toBe(false);
  for (const status of ['AUTHORIZED', 'IN_APPROVAL', 'APPROVED', 'RELEASED'] as const)
    expect(canSkipLine({}, template, { tab: 'fullSupply', status })).toBe(false);
});

it('does not resurrect an unsaved added line removed before Sync', () => {
  const draft = buildRequisitionDraft(base);
  draft.addedLines = [{ ...recordLine({ id: 'c' }), orderable: { id: 'p', versionNumber: 1 } }];
  draft.removedLineIds = ['c'];
  expect(applyRequisitionDraft(base, draft).requisitionLineItems.map(({ id }) => id)).toEqual([
    'a',
    'b',
  ]);
});

it.each([10, null])(
  'retains invalid numeric input with baseline %s until it is corrected',
  (quantity) => {
    const original = {
      ...base,
      requisitionLineItems: base.requisitionLineItems.map((line) => ({
        ...line,
        requestedQuantity: quantity,
      })),
    };
    const draft = buildRequisitionDraft(original);
    draft.lines.a = { requestedQuantity: 'invalid' };
    expect(rebaseRequisitionDraft(original, draft).lines.a).toEqual({
      requestedQuantity: 'invalid',
    });
    expect(
      applyRequisitionDraft(original, draft).requisitionLineItems[0].requestedQuantity,
    ).toBeNull();
  },
);

it('rebases a synced addition by product when the server assigns a new line id', () => {
  const original = { ...base, requisitionLineItems: [] };
  const draft = buildRequisitionDraft(original);
  draft.addedLines = [recordLine({ id: 'local', requestedQuantity: 3 })];
  draft.lines.local = { requestedQuantity: '3' };
  const saved = {
    ...original,
    requisitionLineItems: [recordLine({ id: 'server', requestedQuantity: 3 })],
  };
  expect(rebaseRequisitionDraft(saved, draft)).toEqual(buildRequisitionDraft(saved));
  expect(applyRequisitionDraft(saved, draft).requisitionLineItems).toHaveLength(1);
});

it('keeps a re-added product and its saved line removal during rebase', () => {
  const original = {
    ...base,
    requisitionLineItems: [recordLine({ id: 'saved' })],
  };
  const draft = buildRequisitionDraft(original);
  draft.removedLineIds = ['saved'];
  const added = recordLine({ id: 're-added' });
  draft.addedLines = [added];
  draft.lines['re-added'] = { requestedQuantity: '7' };

  const rebased = rebaseRequisitionDraft(original, draft);

  expect(rebased.addedLines).toEqual([added]);
  expect(rebased.removedLineIds).toEqual(['saved']);
  expect(rebased.lines).toEqual({ 're-added': { requestedQuantity: '7' } });
  expect(applyRequisitionDraft(original, rebased).requisitionLineItems).toEqual([
    { ...added, requestedQuantity: 7 },
  ]);
});

it('rebases patient cells individually, clears undone changes, and upgrades older drafts', () => {
  const draft = buildRequisitionDraft(base);
  draft.patients = { 'TBData:numberOfAdultPatients': { values: { 0: '٠١٢' } } };
  const changed = applyRequisitionDraft(base, draft);
  expect(parsePatients(changed.patientsData).TBData[0][0].data[0].value).toBe(12);
  expect(rebaseRequisitionDraft(changed, draft).patients).toBeNull();
  const older = { ...draft };
  delete older.patients;
  expect(rebaseRequisitionDraft(base, older)).toEqual(buildRequisitionDraft(base));
  expect(base.patientsData).toBeUndefined();
});

it('keeps approver TC overrides on a calculated patients column and preserves the original string', () => {
  const req = {
    ...base,
    status: 'AUTHORIZED' as const,
    patientsData: ' {broken ',
    template: {
      patientsTabEnabled: true,
      columnsMap: {
        numberOfPatientsOnTreatmentNextMonth: column('numberOfPatientsOnTreatmentNextMonth'),
      },
    },
  };
  const draft = buildRequisitionDraft(req);
  draft.lines.a = { numberOfPatientsOnTreatmentNextMonth: '15' };
  const saved = applyRequisitionDraft(req, draft);
  expect(saved.requisitionLineItems[0].numberOfPatientsOnTreatmentNextMonth).toBe(15);
  expect(saved.patientsData).toBe(req.patientsData);
});

it('rebases a local patient cell over newer server months without replacing them', () => {
  const draft = buildRequisitionDraft(base);
  draft.patients = { 'TBData:numberOfAdultPatients': { values: { 0: '12' } } };
  const server = {
    ...base,
    patientsData: JSON.stringify({
      TBData: [
        [
          {
            key: 'numberOfAdultPatients',
            isSkipped: false,
            data: [
              { value: 3, disabled: false },
              { value: 7, disabled: false },
            ],
          },
        ],
      ],
      leprosyData: [[]],
    }),
  };
  const result = parsePatients(applyRequisitionDraft(server, draft).patientsData);
  expect(result.TBData[0][0].data.slice(0, 2).map((month) => month.value)).toEqual([12, 7]);
});

it('keeps local patient changes when a newer unreadable server value cannot be rebased', () => {
  const req = { ...base, patientsData: '{broken' };
  const draft = {
    ...buildRequisitionDraft(req),
    patients: { 'TBData:numberOfAdultPatients': { values: { 0: '12' } } },
  };
  expect(rebaseRequisitionDraft(req, draft).patients).toEqual(draft.patients);
  expect(applyRequisitionDraft(req, draft).patientsData).toBe(req.patientsData);
});

it('drops patient changes after typing into an empty cell and clearing it', () => {
  const draft = buildRequisitionDraft(base);
  draft.patients = { 'TBData:numberOfAdultPatients': { values: { 0: '12' } } };
  const typed = rebaseRequisitionDraft(base, draft);
  expect(
    parsePatients(applyRequisitionDraft(base, typed).patientsData).TBData[0][0].data[0].value,
  ).toBe(12);
  typed.patients = { 'TBData:numberOfAdultPatients': { values: { 0: '' } } };
  expect(rebaseRequisitionDraft(base, typed)).toEqual(buildRequisitionDraft(base));
});

it('merges disjoint edits and asks only for fields changed on both sides', () => {
  const draft = buildRequisitionDraft(base);
  draft.lines.a = { requestedQuantity: '12' };
  draft.draftStatusMessage = 'Mine';
  const fresh = {
    ...base,
    draftStatusMessage: 'Theirs',
    datePhysicalStockCountCompleted: '2026-11-05',
  };
  const values = draftBaseValues(base, draft);
  const result = mergeRequisitionDraft(fresh, draft, values, base);
  expect(result.draft.lines.a.requestedQuantity).toBe('12');
  expect(result.draft.datePhysicalStockCountCompleted).toBe('2026-11-05');
  expect(result.conflicts.map((field) => field.path)).toEqual(['draftStatusMessage']);
  expect(
    mergeRequisitionDraft(fresh, draft, values, base, { draftStatusMessage: 'server' }).draft
      .draftStatusMessage,
  ).toBe('Theirs');
});
it('clears an ambiguously accepted edit when it already matches the server', () => {
  const draft = buildRequisitionDraft(base);
  draft.lines.a = { requestedQuantity: '12' };
  const fresh = applyRequisitionDraft(base, draft);
  const result = mergeRequisitionDraft(fresh, draft, draftBaseValues(base, draft), base);
  expect(result.conflicts).toEqual([]);
  expect(result.draft.lines).toEqual({});
});

it('retains edits typed after a lost save when GET confirms the attempted value', () => {
  const sent = buildRequisitionDraft(base);
  sent.lines.a = { requestedQuantity: '12' };
  const attempted = applyRequisitionDraft(base, sent);
  const later = { ...sent, lines: { a: { requestedQuantity: '14' } } };
  const result = mergeRequisitionDraft(
    attempted,
    later,
    draftBaseValues(base, later),
    base,
    {},
    attempted,
  );
  expect(result.conflicts).toEqual([]);
  expect(result.draft.lines.a.requestedQuantity).toBe('14');
});

it('merges different fields on one product and resolves only a competing quantity', () => {
  const original = {
    ...base,
    template: {
      columnsMap: {
        ...base.template.columnsMap,
        remarks: column('remarks', 1, {
          source: 'USER_INPUT',
          columnDefinition: { columnType: 'TEXT' },
        }),
      },
    },
  } as RequisitionRecord;
  const draft = buildRequisitionDraft(original);
  draft.lines.a = { requestedQuantity: '12' };
  const fresh = {
    ...original,
    requisitionLineItems: original.requisitionLineItems.map((line) =>
      line.id === 'a' ? { ...line, remarks: 'Server note', requestedQuantity: 10 } : line,
    ),
  };
  const result = mergeRequisitionDraft(fresh, draft, draftBaseValues(original, draft), original);
  expect(result.conflicts.map((field) => field.path)).toEqual(['lines/a/requestedQuantity']);
  const merged = mergeRequisitionDraft(fresh, draft, draftBaseValues(original, draft), original, {
    'lines/a/requestedQuantity': 'yours',
  });
  expect(applyRequisitionDraft(fresh, merged.draft).requisitionLineItems[0]).toMatchObject({
    requestedQuantity: 12,
    remarks: 'Server note',
  });
});

it('retains an edited product removed on the server until the user chooses its fate', () => {
  const draft = buildRequisitionDraft(base);
  draft.lines.a = { requestedQuantity: '12' };
  const values = draftBaseValues(base, draft);
  const fresh = { ...base, requisitionLineItems: [] };
  expect(mergeRequisitionDraft(fresh, draft, values).conflicts).toHaveLength(1);
  const yours = mergeRequisitionDraft(fresh, draft, values, fresh, {
    'lines/a/requestedQuantity': 'yours',
  });
  expect(applyRequisitionDraft(fresh, yours.draft).requisitionLineItems).toContainEqual(
    expect.objectContaining({ id: 'a', requestedQuantity: 12 }),
  );
  const server = mergeRequisitionDraft(fresh, draft, values, fresh, {
    'lines/a/requestedQuantity': 'server',
  });
  expect(server.draft.addedLines).toEqual([]);
});

it('keeps legacy removals with unknown bases and uses stored header bases', () => {
  const draft = buildRequisitionDraft(base);
  draft.removedLineIds = ['a'];
  const fresh = { ...base, draftStatusMessage: 'Server comment' };
  const result = mergeRequisitionDraft(fresh, draft, {
    draftStatusMessage: '',
    datePhysicalStockCountCompleted: null,
  });
  expect(result.draft.removedLineIds).toEqual(['a']);
  expect(result.conflicts.map((field) => field.path)).not.toContain('draftStatusMessage');
  expect(result.draft.draftStatusMessage).toBe('Server comment');
});

it('compares adjustment values independently of server ids and row order', () => {
  const original = {
    ...base,
    requisitionLineItems: base.requisitionLineItems.map((item) => ({
      ...item,
      stockAdjustments: [{ id: 'server-id', reasonId: 'r', quantity: 2 }],
    })),
  };
  const draft = buildRequisitionDraft(original);
  draft.lines.a = {
    stockAdjustments: [
      { reasonId: 'r', quantity: 3 },
      { reasonId: 's', quantity: 4 },
    ],
  };
  const fresh = {
    ...original,
    requisitionLineItems: original.requisitionLineItems.map((item) => ({
      ...item,
      stockAdjustments: [
        { id: 's-id', reasonId: 's', quantity: 4 },
        { id: 'new-id', reasonId: 'r', quantity: 3 },
      ],
    })),
  };
  const result = mergeRequisitionDraft(fresh, draft, draftBaseValues(original, draft), original);
  expect(result.conflicts).toEqual([]);
  expect(result.draft.lines).toEqual({});
});

it('removes Non-Full Supply lines only up to Submitted, as legacy', () => {
  for (const status of ['INITIATED', 'SUBMITTED', 'REJECTED'])
    expect(canRemoveLine(false, true, status)).toBe(true);
  for (const status of ['AUTHORIZED', 'IN_APPROVAL'])
    expect(canRemoveLine(false, true, status)).toBe(false);
  expect(canRemoveLine(true, true, 'INITIATED')).toBe(false);
});

const defaultsTemplate = {
  columnsMap: {
    beginningBalance: column('beginningBalance', 0, { source: 'USER_INPUT' }),
    approvedQuantity: column('approvedQuantity', 1, { source: 'USER_INPUT' }),
  },
};

it.each([
  ['CHAM', 'ess', false, 7, undefined, 0, 0],
  ['CHAM', 'ess', false, undefined, null, 0, null],
  ['CHAM', 'ess', true, 7, 4, 7, 4],
  ['CHAM', 'tb', false, 7, 4, 7, 4],
  [undefined, 'ess', false, 7, undefined, 7, 0],
] as const)(
  'applies Malawi defaults for operator %s, program %s, skipped=%s',
  (operator, program, skipped, approvedQuantity, beginningBalance, approved, balance) => {
    const raw = recordLine({ skipped, approvedQuantity, beginningBalance });
    const req = { ...base, template: defaultsTemplate, requisitionLineItems: [raw] };
    const draft = buildRequisitionDraft(req);
    const defaults = malawiLineDefaults(operator, program);
    const working = applyRequisitionDraft(req, draft, undefined, defaults);
    expect(working.requisitionLineItems[0]).toMatchObject({
      approvedQuantity: approved,
      beginningBalance: balance,
    });
    expect(raw).toMatchObject({ approvedQuantity, beginningBalance });
    expect(rebaseRequisitionDraft(req, draft, undefined, defaults)).toEqual(draft);
  },
);

it('keeps an explicit edit back to the raw CHAM quantity across a concurrent refresh', () => {
  const raw = {
    ...base,
    template: defaultsTemplate,
    status: 'AUTHORIZED' as const,
    eTag: 'original',
    requisitionLineItems: [recordLine({ id: 'a', approvedQuantity: 7 })],
  };
  const defaults = malawiLineDefaults('CHAM', 'ess');
  const draft = buildRequisitionDraft(raw);
  expect(
    applyRequisitionDraft(raw, draft, undefined, defaults).requisitionLineItems[0].approvedQuantity,
  ).toBe(0);
  draft.lines.a = { approvedQuantity: '7' };
  const fresh = { ...raw, eTag: 'refreshed' };
  const values = draftBaseValues(raw, draft);
  expect(values['lines/a/approvedQuantity']).toBe(7);
  const refreshed = mergeRequisitionDraft(fresh, draft, values, raw, {}, undefined, defaults);
  expect(refreshed.conflicts).toEqual([]);
  expect(refreshed.draft.lines.a).toEqual({ approvedQuantity: '7' });
  const working = applyRequisitionDraft(fresh, refreshed.draft, undefined, defaults);
  expect(working.eTag).toBe('refreshed');
  expect(transformRequisition(working).requisitionLineItems[0].approvedQuantity).toBe(7);
});

it('keeps comments and discards older product changes before saving a read-only approval', () => {
  const draft = buildRequisitionDraft(base);
  draft.draftStatusMessage = 'Review complete';
  draft.lines.a = { approvedQuantity: '14', remarks: 'old', skipped: true, stockAdjustments: [] };
  draft.addedLines = [recordLine({ id: 'added' })];
  draft.removedLineIds = ['b'];
  const policy = requisitionCapabilities({
    ...base,
    status: 'IN_APPROVAL',
    currentNodeId: 'node',
    approvalNodes: ['node'],
    grants: [],
  });
  const forSave = draftForPermittedFields(draft, policy);
  expect(forSave.lines.a).toEqual({});
  expect(forSave.addedLines).toEqual([]);
  expect(forSave.removedLineIds).toEqual([]);
  expect(forSave.draftStatusMessage).toBe('Review complete');
  expect(policy.actions).toContain('approve');
  expect(draft.lines.a.approvedQuantity).toBe('14');
});
