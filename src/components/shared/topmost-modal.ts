import { useEffect, useState } from 'react';

const OPEN_MODAL = [
  '[data-slot="dialog-content"][data-open]',
  '[data-slot="alert-dialog-content"][data-open]',
  '[data-slot="sheet-content"][data-open]',
].join(', ');

function portalRoot(element: Element | null) {
  let node = element;
  while (node?.parentElement && node.parentElement !== node.ownerDocument.body)
    node = node.parentElement;
  return node?.parentElement ? node : null;
}

// Two modals opened in one render each hide the other; the one opened last must stay usable.
export function useTopmostModal<T extends Element>(open: boolean) {
  const [element, setElement] = useState<T | null>(null);
  useEffect(() => {
    const root = portalRoot(element);
    if (!open || !root) return;
    const surface = () => {
      if (!root.hasAttribute('aria-hidden')) return;
      for (let next = root.nextElementSibling; next; next = next.nextElementSibling)
        if (next.querySelector(OPEN_MODAL)) return;
      root.removeAttribute('aria-hidden');
    };
    surface();
    const observer = new MutationObserver(surface);
    observer.observe(root, { attributes: true, attributeFilter: ['aria-hidden'] });
    return () => observer.disconnect();
  }, [open, element]);
  return setElement;
}
