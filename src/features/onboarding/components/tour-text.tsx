import type { ParseKeys } from 'i18next';
import {
  CircleHelpIcon,
  FilterIcon,
  HistoryIcon,
  type LucideIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Settings2Icon,
  XIcon,
} from 'lucide-react';
import { Children, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Kbd, KbdGroup } from '@/components/ui/kbd';

function Shortcut({ letter }: { letter: string }) {
  return (
    <KbdGroup>
      <Kbd size="sm">Ctrl</Kbd>
      <Kbd size="sm">{letter}</Kbd>
    </KbdGroup>
  );
}

/** A button named in the copy, drawn with the icon and label it has on screen. */
function Control({ icon: Icon, label }: { icon: LucideIcon; label: ParseKeys }) {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" wrap="normal">
      <Icon aria-hidden="true" data-icon="inline-start" />
      {t(label)}
    </Badge>
  );
}

/** What each `<token/>` in tour copy draws: keys as keys, buttons as chips. */
export const TOUR_TOKENS = {
  sidebarKeys: <Shortcut letter="B" />,
  searchKeys: <Shortcut letter="K" />,
  backToLegacy: <Control icon={HistoryIcon} label="legacy.label" />,
  showGuide: <Control icon={CircleHelpIcon} label="onboarding.show-guide" />,
  filters: <Control icon={FilterIcon} label="data-table.filters" />,
  view: <Control icon={Settings2Icon} label="data-table.view" />,
  clearSelection: <Control icon={XIcon} label="data-table.clear-selection" />,
  search: <Control icon={SearchIcon} label="facility-program.search" />,
  add: <Control icon={PlusIcon} label="stock-events.add" />,
  refresh: <Control icon={RefreshCwIcon} label="home.refresh" />,
} satisfies Record<string, ReactElement>;

type TourToken = keyof typeof TOUR_TOKENS;

const isToken = (name: string): name is TourToken => Object.hasOwn(TOUR_TOKENS, name);

/** Tour copy with its `<token/>`s drawn; an unknown token stays as its name. */
export function TourText({ i18nKey }: { i18nKey: ParseKeys }) {
  const { t } = useTranslation();
  // toArray keys the parts by position, which is fixed for a given text.
  return Children.toArray(
    t(i18nKey)
      .split(/<(\w+)\/>/)
      .map((part, at) => (at % 2 === 1 && isToken(part) ? TOUR_TOKENS[part] : part)),
  );
}
