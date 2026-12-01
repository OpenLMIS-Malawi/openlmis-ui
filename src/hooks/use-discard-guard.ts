import { useBlocker } from '@tanstack/react-router';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { isUnloadAllowed, type LeaveIntent, useLeaveGuard } from '@/hooks/use-leave-guard';

type DiscardGuardOptions = {
  /** True once the page may be left without asking, e.g. right after a save. */
  allowLeave?: () => boolean;
  /** Holds leaving during a save; it goes ahead once nothing is unsaved. */
  pending?: boolean;
  flushBeforeLeave?: () => Promise<boolean>;
};

type PendingLeave = { proceed: () => void; intent: LeaveIntent };

/** While there are unsaved changes, leaving the page or signing out asks first; the dialog's props. */
export function useDiscardGuard(
  dirty: boolean,
  { allowLeave, pending = false, flushBeforeLeave }: DiscardGuardOptions = {},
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
        current.pathname.replace(/%2c/gi, ',') === next.pathname.replace(/%2c/gi, ',') ||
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
    if (!leaving && pending === holdingClick.current) return;
    if (leaving || pending || dirty) blocker.reset?.();
    else blocker.proceed?.();
  }, [blocked, leaving, pending, dirty, blocker.reset, blocker.proceed]);

  const [pendingLeave, setPendingLeave] = useState<PendingLeave | null>(null);
  const heldLeave = useRef<PendingLeave | null>(null);
  const holdLeave = useCallback((leave: PendingLeave | null) => {
    heldLeave.current = leave;
    setPendingLeave(leave);
  }, []);
  const leaveIfAsked = useCallback(() => {
    const leave = heldLeave.current;
    if (!leave) return false;
    holdLeave(null);
    leave.proceed();
    return true;
  }, [holdLeave]);
  const [flushingLeave, setFlushingLeave] = useState(false);
  const flushLeave = useEffectEvent(async (leave: PendingLeave) => {
    setFlushingLeave(true);
    try {
      if ((await flushBeforeLeave?.()) && heldLeave.current === leave) leaveIfAsked();
    } finally {
      setFlushingLeave(false);
    }
  });
  const askToLeave = useCallback(
    (proceed: () => void, intent: LeaveIntent) => {
      setFlushingLeave(deviceDraft);
      holdLeave({ proceed, intent });
    },
    [deviceDraft, holdLeave],
  );
  useLeaveGuard(!leaving && (dirty || deviceDraft), askToLeave);
  useEffect(() => {
    if (!pendingLeave || pending) return;
    if (deviceDraft) void flushLeave(pendingLeave);
    // A page that takes the leave itself right after its save gets to it first.
    else if (leaving || !dirty) queueMicrotask(leaveIfAsked);
  }, [pendingLeave, pending, deviceDraft, leaving, dirty, leaveIfAsked]);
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
