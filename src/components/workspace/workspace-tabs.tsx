import {
  type HistoryState,
  Link,
  type LinkProps,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import { type ComponentProps, createContext, type ReactNode, useContext, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOfflineNavigation } from '@/components/app-shell/offline-navigation';
import { usePageHidden } from '@/components/shared/page-visibility';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WorkspaceActions, WorkspaceFooter } from '@/components/workspace/workspace';
import { isOnline, useOnline } from '@/lib/online';
import { TOUR_ANCHORS } from '@/lib/tour-anchors';

type WorkspaceTab = {
  to: NonNullable<LinkProps['to']>;
  params?: Record<string, string>;
  label: string;
  connectionRequired?: boolean;
};

type WorkspaceTabsProps = {
  label: string;
  tabs: readonly WorkspaceTab[];
  linkState?: HistoryState;
  wrap?: 'column' | 'grid';
  children: ReactNode;
};

export function WorkspaceTabs({
  label,
  tabs,
  linkState,
  wrap = 'column',
  children,
}: WorkspaceTabsProps) {
  const router = useRouter();
  const online = useOnline();
  const offline = useOfflineNavigation();
  const { pathname } = useLocation();
  const current = pathname.replace(/\/$/, '');
  const tab =
    tabs.find(
      (item) =>
        router.buildLocation({ to: item.to, params: item.params } as never).pathname === current,
    )?.to ?? tabs[0]?.to;

  return (
    <Tabs spacing="page" value={tab}>
      <div className="@container">
        <TabsList
          aria-label={label}
          data-tour={TOUR_ANCHORS.editorTabs}
          size="lg"
          wrap={wrap === 'grid' ? true : 'column'}
        >
          {tabs.map((item) => (
            <TabsTrigger
              key={item.to}
              nativeButton={false}
              render={
                <Link
                  aria-describedby={
                    item.connectionRequired && !online ? offline.descriptionId : undefined
                  }
                  aria-disabled={item.connectionRequired && !online ? true : undefined}
                  onClick={(event) => {
                    if (!item.connectionRequired || isOnline()) return;
                    event.preventDefault();
                    offline.show(event.currentTarget);
                  }}
                  params={item.params as never}
                  state={linkState}
                  to={item.to}
                />
              }
              value={item.to}
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={tab}>{children}</TabsContent>
    </Tabs>
  );
}

type Slots = {
  footer: HTMLElement | null;
  actions: HTMLElement | null;
  setActions: (element: HTMLElement | null) => void;
};

const SlotsContext = createContext<Slots>({ footer: null, actions: null, setActions: () => {} });

export function WorkspaceSlots({ children }: { children: ReactNode }) {
  const [footer, setFooter] = useState<HTMLElement | null>(null);
  const [actions, setActions] = useState<HTMLElement | null>(null);
  return (
    <SlotsContext value={{ footer, actions, setActions }}>
      {children}
      <div className="contents" ref={setFooter} />
    </SlotsContext>
  );
}

export function WorkspaceActionsSlot() {
  const { setActions } = useContext(SlotsContext);
  return <div className="contents" ref={setActions} />;
}

export function WorkspaceActionsPortal({ children }: { children: ReactNode }) {
  const { actions } = useContext(SlotsContext);
  return actions ? createPortal(<WorkspaceActions>{children}</WorkspaceActions>, actions) : null;
}

type WorkspaceFooterPortalProps = {
  children: ReactNode;
  width?: ComponentProps<typeof WorkspaceFooter>['width'];
};

export function WorkspaceFooterPortal({ children, width = 'narrow' }: WorkspaceFooterPortalProps) {
  const { footer } = useContext(SlotsContext);
  const hidden = usePageHidden();
  return footer
    ? createPortal(
        <div className={hidden ? undefined : 'contents'} hidden={hidden} inert={hidden}>
          <WorkspaceFooter width={width}>{children}</WorkspaceFooter>
        </div>,
        footer,
      )
    : null;
}
