import { render, screen } from '@testing-library/react';
import { useTranslation } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { LanguageSwitcher } from '@/components/app-shell/language-switcher';
import { TextDirectionProvider } from '@/components/i18n/text-direction';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initI18n } from '@/integrations/i18n';

const catalogFiles = import.meta.glob<string>('/public/locales/*.json', {
  eager: true,
  query: '?raw',
  import: 'default',
});

vi.mock('i18next-http-backend', () => ({
  default: class {
    static type = 'backend';
    type = 'backend';
    read(language: string, _namespace: string, callback: (error: null, data: unknown) => void) {
      callback(null, JSON.parse(catalogFiles[`/public/locales/${language}.json`]));
    }
  },
}));

function Page() {
  const { t } = useTranslation();
  return (
    <TextDirectionProvider>
      <TooltipProvider>
        <LanguageSwitcher />
        <p>{t('users.title')}</p>
      </TooltipProvider>
    </TextDirectionProvider>
  );
}

describe('LanguageSwitcher', () => {
  it('boots in English with a stored Arabic locale and hides the language control', async () => {
    localStorage.setItem('i18nextLng', 'ar-EG');
    await initI18n();
    render(<Page />);

    expect(screen.getByText('Users')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.queryByRole('button', { name: 'Change Language' })).not.toBeInTheDocument();
  });
});
