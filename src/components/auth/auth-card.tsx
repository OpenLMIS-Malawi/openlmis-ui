import { Link } from '@tanstack/react-router';
import { Loader2Icon } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/app-shell/language-switcher';
import { Logo } from '@/components/app-shell/logo';
import { ThemeSwitcher } from '@/components/app-shell/theme-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { useAppName } from '@/lib/app-configuration';

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  const appName = useAppName();

  return (
    <section className="@container relative flex min-h-svh w-full flex-col items-center justify-center bg-muted px-4 pt-16 pb-8 text-foreground dark:bg-background">
      <title>{`${title} - ${appName}`}</title>
      <div className="absolute top-4 end-4 flex items-center gap-1">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>

      <div className="flex w-full max-w-sm flex-col items-center gap-4 @2xl:max-w-3xl @2xl:gap-6">
        <p className="text-balance text-center font-bold text-lg leading-snug tracking-tight @2xl:text-2xl">
          {appName}
        </p>
        <div className="grid w-full overflow-hidden rounded-2xl bg-card shadow-lg ring-1 ring-foreground/10 @2xl:grid-cols-2">
          <div className="flex min-w-0 items-center justify-center border-b px-6 py-6 @2xl:border-e @2xl:border-b-0 @2xl:px-10 @2xl:py-12">
            <Logo alt="" className="h-36 max-w-full object-contain @2xl:h-60" />
          </div>
          <div className="min-w-0">
            <Card frame="none">
              {children}
              <CardFooter align="center">
                <p className="text-muted-foreground text-sm">
                  {t('login.powered-by')}{' '}
                  <a
                    className="underline underline-offset-4 hover:text-primary"
                    href="https://openlmis.org/"
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    OpenLMIS
                  </a>
                  .
                </p>
              </CardFooter>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}

export function AuthHeader({ children }: { children: ReactNode }) {
  return <CardHeader>{children}</CardHeader>;
}

const focusOnMount = (element: HTMLElement | null) => element?.focus();

type AuthTitleProps = {
  /** Takes focus as it appears, for a card that replaces the form the user was in. */
  focus?: boolean;
  children: ReactNode;
};

export function AuthTitle({ focus = false, children }: AuthTitleProps) {
  return (
    <div
      className="outline-none"
      ref={focus ? focusOnMount : undefined}
      tabIndex={focus ? -1 : undefined}
    >
      <CardTitle aria-level={1} role="heading" size="lg">
        {children}
      </CardTitle>
    </div>
  );
}

export function AuthForm({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form noValidate onSubmit={submit}>
      <FieldGroup>{children}</FieldGroup>
    </form>
  );
}

export function AuthSubmit({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    // Focusable while pending, so pressing it does not drop keyboard focus.
    <Button disabled={pending} focusableWhenDisabled={pending} type="submit" width="full">
      {pending && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
      {children}
    </Button>
  );
}

type AuthLinkProps = {
  to: '/login' | '/forgot-password';
  newTab?: boolean;
  children: ReactNode;
};

export function AuthLink({ to, newTab = false, children }: AuthLinkProps) {
  return (
    <Link
      className="rounded-sm text-sm text-muted-foreground outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      target={newTab ? '_blank' : undefined}
      to={to}
    >
      {children}
    </Link>
  );
}
