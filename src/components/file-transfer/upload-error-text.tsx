import { useTranslation } from 'react-i18next';

export function UploadErrorText({
  explanation,
  message,
}: {
  explanation?: string;
  message: string;
}) {
  const { t } = useTranslation();
  // The server's English text keeps its own direction on RTL pages.
  if (!explanation) return <span dir="auto">{message}</span>;
  return (
    <span className="flex flex-col gap-1">
      <span>{explanation}</span>
      <span className="text-muted-foreground text-xs">
        {t('file-transfer.server-detail', { message })}
      </span>
    </span>
  );
}
