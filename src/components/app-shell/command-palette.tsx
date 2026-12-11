import { useNavigate } from '@tanstack/react-router';
import type { ParseKeys } from 'i18next';
import { type LucideIcon, SearchIcon, WifiOffIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useAccountLinks,
  useContactSupportLink,
  useNavGroups,
} from '@/components/app-shell/nav-access';
import { useOfflineNavigation } from '@/components/app-shell/offline-navigation';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Kbd, KbdGroup } from '@/components/ui/kbd';
import { isNavParent } from '@/lib/config';
import { hasOpenDialog } from '@/lib/has-open-dialog';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';
import type { LiveNavItem, LiveNavLink } from '@/lib/types';

type PaletteSection = {
  headingKey?: ParseKeys;
  icon?: LucideIcon;
  links: LiveNavLink[];
};

// Top-level links share one unlabelled section; each parent becomes a section headed by its title.
function toSections(items: LiveNavItem[]): PaletteSection[] {
  return [
    { links: items.filter((item): item is LiveNavLink => !isNavParent(item)) },
    ...items.filter(isNavParent).map((parent) => ({
      headingKey: parent.titleKey,
      ...(parent.icon && { icon: parent.icon }),
      links: parent.items,
    })),
  ].filter((section) => section.links.length > 0);
}

export function CommandPalette() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const offline = useOfflineNavigation();
  const [open, setOpen] = useState(false);
  const paletteRef = useRef<HTMLDivElement>(null);
  const navGroups = useNavGroups();
  const accountLinks = useAccountLinks();
  const supportLink = useContactSupportLink();
  const supportTitle = t(supportLink.titleKey);
  const accountHeading = t('nav-user.account-menu');
  const sections = useMemo(
    () => toSections(navGroups.flatMap((group) => group.items)),
    [navGroups],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (
          hasOpenDialog({ exclude: paletteRef.current?.closest('[role=dialog]'), modalOnly: true })
        )
          return;
        setOpen((isOpen) => !isOpen);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <button
        className="hidden h-8 w-56 items-center gap-2 rounded-md border border-border bg-muted/60 px-3 text-muted-foreground text-xs transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/50 sm:inline-flex"
        data-tour={TOUR_ANCHORS.shellSearch}
        onClick={() => setOpen(true)}
        type="button"
      >
        <SearchIcon className="size-4 shrink-0" />
        <span className="flex-1 text-start">{t('command.search')}</span>
        <KbdGroup>
          <Kbd size="sm">Ctrl</Kbd>
          <Kbd size="sm">K</Kbd>
        </KbdGroup>
      </button>

      <CommandDialog
        description={t('command.placeholder')}
        onOpenChange={setOpen}
        open={open}
        title={t('command.title')}
      >
        <Command ref={paletteRef}>
          <CommandInput placeholder={t('command.placeholder')} />
          <CommandList>
            <CommandEmpty>{t('command.empty')}</CommandEmpty>
            {sections.map((section) => {
              const heading = section.headingKey && t(section.headingKey);
              return (
                <CommandGroup heading={heading} key={section.headingKey ?? 'top-level'}>
                  {section.links.map((link) => {
                    const title = t(link.titleKey);
                    return (
                      <CommandItem
                        key={link.titleKey}
                        data-unavailable={link.connectionRequired || undefined}
                        aria-describedby={
                          link.connectionRequired ? offline.descriptionId : undefined
                        }
                        onSelect={() => {
                          if (link.connectionRequired) {
                            offline.show();
                            return;
                          }
                          setOpen(false);
                          navigate({ to: link.to });
                        }}
                        value={heading ? `${heading} ${title}` : title}
                      >
                        {link.icon ? <link.icon /> : section.icon && <section.icon />}
                        {link.connectionRequired && <WifiOffIcon aria-hidden="true" />}
                        <span className="min-w-0">
                          <span className="block">{title}</span>
                          {link.connectionRequired && (
                            <span
                              aria-hidden="true"
                              className="block text-xs text-muted-foreground"
                            >
                              {t('offline.connection-required')}
                            </span>
                          )}
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              );
            })}
            <CommandGroup heading={accountHeading}>
              {accountLinks.map((link) => {
                const title = t(link.titleKey);
                return (
                  <CommandItem
                    key={link.to}
                    data-unavailable={link.connectionRequired || undefined}
                    aria-describedby={link.connectionRequired ? offline.descriptionId : undefined}
                    onSelect={() => {
                      if (link.connectionRequired) {
                        offline.show();
                        return;
                      }
                      setOpen(false);
                      navigate({ to: link.to });
                    }}
                    value={`${accountHeading} ${title}`}
                  >
                    <link.icon />
                    {link.connectionRequired && <WifiOffIcon aria-hidden="true" />}
                    <span className="min-w-0">
                      <span className="block">{title}</span>
                      {link.connectionRequired && (
                        <span aria-hidden="true" className="block text-xs text-muted-foreground">
                          {t('offline.connection-required')}
                        </span>
                      )}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            <CommandGroup>
              <CommandItem
                onSelect={() => {
                  window.open(supportLink.href, '_blank', 'noopener,noreferrer');
                  setOpen(false);
                }}
                value={supportTitle}
              >
                <supportLink.icon />
                <span>{supportTitle}</span>
                <span className="sr-only">{t('nav.contact-support.new-tab')}</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
