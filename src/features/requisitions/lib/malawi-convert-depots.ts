import type { DepotMap, DepotOffers } from '@/features/requisitions/lib/convert-search';
import { getSessionUserId, subscribeSessionScope } from '@/lib/session-scope';

type Owner = string | null | undefined;
const DEPOT_CHOICE_PREFIX = 'openlmis.convert-depots:';
const storageKey = (owner: string) => `${DEPOT_CHOICE_PREFIX}${owner}`;

function readChoices(owner: Owner): Record<string, string> {
  if (!owner) return {};
  try {
    const raw = sessionStorage.getItem(storageKey(owner));
    const value: unknown = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        )
      : {};
  } catch {
    return {};
  }
}
function writeChoices(owner: Owner, choices: DepotMap) {
  if (!owner) return;
  try {
    if (Object.keys(choices).length)
      sessionStorage.setItem(storageKey(owner), JSON.stringify(choices));
    else sessionStorage.removeItem(storageKey(owner));
  } catch {}
}

export function savedDepotChoices(owner: Owner, rows: readonly DepotOffers[]): DepotMap {
  const choices = readChoices(owner);
  let pruned = false;
  for (const {
    requisition: { id },
    supplyingDepots,
  } of rows) {
    if (Object.hasOwn(choices, id) && !supplyingDepots.some((depot) => depot?.id === choices[id])) {
      delete choices[id];
      pruned = true;
    }
  }
  if (pruned) writeChoices(owner, choices);
  return choices;
}

export function rememberDepotChoice(owner: Owner, requisitionId: string, depot: string) {
  if (depot) writeChoices(owner, { ...readChoices(owner), [requisitionId]: depot });
  else forgetDepotChoices(owner, [requisitionId]);
}

export function forgetDepotChoices(owner: Owner, ids: readonly string[]) {
  const choices = readChoices(owner);
  for (const id of ids) delete choices[id];
  writeChoices(owner, choices);
}

let previousOwner = getSessionUserId();
if (previousOwner) {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index--) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(DEPOT_CHOICE_PREFIX) && key !== storageKey(previousOwner))
        sessionStorage.removeItem(key);
    }
  } catch {}
}
subscribeSessionScope(() => {
  const owner = getSessionUserId();
  if (owner !== previousOwner) writeChoices(previousOwner, {});
  previousOwner = owner;
});
