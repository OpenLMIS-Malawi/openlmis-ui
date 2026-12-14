import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

export function SetAllApprovedZeroButton({
  disabled,
  apply,
}: {
  disabled: boolean;
  apply?: () => number;
}) {
  const { t } = useTranslation();
  return (
    <Button
      size="lg"
      variant="outline"
      disabled={disabled}
      onClick={() => {
        const count = apply?.() ?? 0;
        if (count > 0)
          toast.success(t('requisitions.edit.set-all-approved-zero-done-title'), {
            description: t('requisitions.edit.set-all-approved-zero-done', { count }),
          });
      }}
    >
      {t('requisitions.edit.set-all-approved-zero')}
    </Button>
  );
}
