import { Trash2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CardActions, useInCards } from '@/components/display/card-actions';
import { Button } from '@/components/ui/button';

export function focusAfterRemove(
  container: HTMLDivElement | null,
  index: number,
  add: HTMLButtonElement | null,
) {
  requestAnimationFrame(() => {
    const buttons = container?.querySelectorAll<HTMLElement>('[data-remove-row]');
    (buttons?.[Math.min(index, buttons.length - 1)] ?? add)?.focus();
  });
}

export function RemoveButton({
  name,
  label,
  onClick,
}: {
  name: string;
  label: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  if (useInCards()) {
    return (
      <CardActions
        label={t('card-actions.actions-for', { name })}
        actions={[
          {
            id: 'remove',
            icon: <Trash2Icon />,
            label,
            destructive: true,
            data: { 'data-remove-row': true },
            onSelect: onClick,
          },
        ]}
      />
    );
  }
  return (
    <div className="flex justify-end">
      <Button
        aria-label={label}
        data-remove-row
        onClick={onClick}
        size="icon-sm"
        variant="destructive"
      >
        <Trash2Icon />
      </Button>
    </div>
  );
}
