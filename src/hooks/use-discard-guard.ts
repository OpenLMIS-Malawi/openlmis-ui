import { useBlocker } from '@tanstack/react-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { isUnloadAllowed, type LeaveIntent, useLeaveGuard } from '@/hooks/use-leave-guard';
import { getSessionScope } from '@/lib/session-scope';

type DiscardGuardOptions = {
  /** True once the page may be left without asking, e.g. right after a save. */
  allowLeave?: () => boolean;
  /** Holds leaving during a save; it goes ahead once nothing is unsaved. */
  pending?: boolean;
  leavesSamePage?: (current: Record<string, unknown>, next: Record<string, unknown>) => boolean;
  flushBeforeLeave?: () => Promise<boolean>;
};

type PendingLeave = { proceed: () => void; intent: LeaveIntent; scope: number };

/** While there are unsaved changes, leaving the page or signing out asks first; the dialog's props. */
export function useDiscardGuard(
  dirty: boolean,
  { allowLeave, pending = false, leavesSamePage, flushBeforeLeave }: DiscardGuardOptions = {},
) {
  const deviceDraft = !!flushBeforeLeave;
  const leaving = allowLeave?.() ?? false;
  // A link click on a changed page waits for the save; Back, Forward and the rest are undone.
  const holdingClick = useRef(false);
  // Opening a dialog keeps the page, so only a different page, or tab, can lose the draft.
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next, action }) => {
      if (
        allowLeave?.() ||
        (current.pathname.replace(/%2c/gi, ',') === next.pathname.replace(/%2c/gi, ',') &&
          !leavesSamePage?.(current.search, next.search)) ||
        next.pathname === '/login'
      )
        return false;
      if (pending) {
        holdingClick.current = dirty && !deviceDraft && (action === 'PUSH' || action === 'REPLACE');
        return true;
      }
      if (flushBeforeLeave) return !(await flushBeforeLeave());
      return dirty;
    },
    enableBeforeUnload: () => dirty && !allowLeave?.() && !isUnloadAllowed(),
    withResolver: true,
  });
  const blocked = blocker.status === 'blocked';
  useEffect(() => {
    if (!blocked) {
      holdingClick.current = false;
      return;
    }
    if (leaving || (pending ? !holdingClick.current : holdingClick.current && dirty)) {
      blocker.reset?.();
    } else if (!pending && !dirty && !deviceDraft) {
      blocker.proceed?.();
    }
  }, [blocked, leaving, pending, dirty, deviceDraft, blocker.reset, blocker.proceed]);

  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const heldLeave = useRef<PendingLeave | null>(null);
  const attemptedFlush = useRef<PendingLeave | null>(null);
  const [flushingLeave, setFlushingLeave] = useState(false);
  const holdLeave = useCallback((leave: PendingLeave | null, flush = false) => {
    heldLeave.current = leave;
    attemptedFlush.current = null;
    setPendingLeave(leave);
    setFlushingLeave(flush);
  }, []);
  const leaveIfAsked = useCallback(() => {
    const leave = heldLeave.current;
    if (!leave) return false;
    holdLeave(null);
    if (leave.scope !== getSessionScope()) return false;
    leave.proceed();
    return true;
  }, [holdLeave]);
  const flushLeave = useEffectEvent(async (leave: PendingLeave) => {
    attemptedFlush.current = leave;
    setFlushingLeave(true);
    try {
      if ((await flushBeforeLeave?.()) && heldLeave.current === leave) leaveIfAsked();
    } finally {
      if (heldLeave.current === leave) setFlushingLeave(false);
    }
  });
  const askToLeave = useCallback(
    (proceed: () => void, intent: LeaveIntent) => {
      holdLeave({ proceed, intent, scope: getSessionScope() }, deviceDraft);
    },
    [deviceDraft, holdLeave],
  );
  useLeaveGuard(!leaving && (dirty || deviceDraft), askToLeave);
  useEffect(() => {
    if (!pendingLeave || heldLeave.current !== pendingLeave || pending) return;
    if (pendingLeave.scope !== getSessionScope()) {
      holdLeave(null);
    } else if (deviceDraft) {
      if (attemptedFlush.current !== pendingLeave) void flushLeave(pendingLeave);
    } else if (leaving || !dirty) {
      // Give a page that handles the exit immediately after saving priority.
      queueMicrotask(() => {
        if (heldLeave.current === pendingLeave) leaveIfAsked();
      });
    }
  }, [pendingLeave, pending, deviceDraft, leaving, dirty, holdLeave, leaveIfAsked]);
  // A page that returns to its list after a save is gone before its save settles.
  const leaveOnUnmount = useEffectEvent(() => {
    if (!deviceDraft && allowLeave?.()) leaveIfAsked();
  });
  useEffect(() => () => leaveOnUnmount(), []);

  return {
    leaveIfAsked,
    /** The props for `DiscardChangesDialog`. */
    dialog: {
      open:
        !pending &&
        !flushingLeave &&
        !leaving &&
        (dirty || deviceDraft) &&
        (pendingLeave !== null || (blocked && !holdingClick.current)),
      signingOut: pendingLeave?.intent === 'sign-out',
      external: pendingLeave !== null,
      onDiscard: () => {
        if (pending) return;
        if (!leaveIfAsked()) blocker.proceed?.();
      },
      onKeepEditing: () => {
        holdLeave(null);
        blocker.reset?.();
      },
    },
  };
}
