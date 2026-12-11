import { beforeEach, expect, it } from 'vitest';
import { useLoginData } from '@/features/auth/store/login-data';
import { seedDepots } from '@/features/requisitions/lib/convert-search';
import {
  forgetDepotChoices,
  rememberDepotChoice,
  savedDepotChoices,
} from '@/features/requisitions/lib/malawi-convert-depots';

beforeEach(() => {
  sessionStorage.clear();
  useLoginData.setState({ referenceDataUserId: 'owner' });
});

it('restores valid choices, removes stale offers and clears successful rows', () => {
  rememberDepotChoice('owner', 'r1', 'depot-2');
  rememberDepotChoice('owner', 'r2', 'unavailable');
  const current = [
    { requisition: { id: 'r1' }, supplyingDepots: [{ id: 'depot-1' }, { id: 'depot-2' }] },
    { requisition: { id: 'r2' }, supplyingDepots: [{ id: 'default' }] },
  ];
  expect(savedDepotChoices('other', current)).toEqual({});
  const saved = savedDepotChoices('owner', current);
  expect(saved).toEqual({ r1: 'depot-2' });
  expect(seedDepots(saved, current)).toEqual({ r1: 'depot-2', r2: 'default' });
  expect(savedDepotChoices('owner', [])).toEqual({ r1: 'depot-2' });
  forgetDepotChoices('owner', ['r1']);
  expect(savedDepotChoices('owner', current)).toEqual({});
});

it('clears the previous owner on identity change and sign-out', () => {
  rememberDepotChoice('owner', 'r1', 'depot-2');
  useLoginData.setState({ referenceDataUserId: 'other' });
  expect(savedDepotChoices('owner', [])).toEqual({});
  rememberDepotChoice('other', 'r1', 'depot-1');
  useLoginData.setState({ referenceDataUserId: null });
  expect(savedDepotChoices('other', [])).toEqual({});
});
