import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { TourText } from '@/features/onboarding/components/tour-text';
import type { TourLegendItem } from '@/features/onboarding/lib/types';

/** Badges in a fixed column, so every meaning starts at the same edge. */
export function TourLegend({ items }: { items: readonly TourLegendItem[] }) {
  const { t } = useTranslation();
  return (
    <table className="mt-3 w-full table-fixed border-collapse">
      <colgroup>
        <col className="w-2/5" />
        <col />
      </colgroup>
      <tbody>
        {items.map(({ label, text, tone, icon: Icon }) => (
          <tr key={label} className="align-top">
            <th scope="row" className="py-1 pe-3 text-start font-normal">
              <Badge variant={tone} wrap="normal">
                {Icon && <Icon aria-hidden="true" data-icon="inline-start" />}
                {t(label)}
              </Badge>
            </th>
            <td className="py-1 text-muted-foreground">
              <TourText i18nKey={text} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
