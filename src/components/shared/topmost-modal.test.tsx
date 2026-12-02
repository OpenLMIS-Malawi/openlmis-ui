import { render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AlertDialog, AlertDialogContent, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';

const portalOf = (element: HTMLElement) => {
  let node = element;
  while (node.parentElement && node.parentElement !== document.body) node = node.parentElement;
  return node;
};

it('keeps the last of two modals opened together usable, and the first covered', async () => {
  render(
    <>
      <Dialog open>
        <DialogContent>
          <DialogTitle>Save Failed</DialogTitle>
        </DialogContent>
      </Dialog>
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Discard Changes?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    </>,
  );

  const first = await screen.findByRole('dialog', { hidden: true });
  const last = await screen.findByRole('alertdialog', { hidden: true });
  await waitFor(() => expect(portalOf(last)).not.toHaveAttribute('aria-hidden'));
  expect(portalOf(first)).toHaveAttribute('aria-hidden', 'true');
});

it('keeps a parent dialog covered while a dialog opened from it is open', async () => {
  const { rerender } = render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>Parent</DialogTitle>
        <Dialog open={false}>
          <DialogContent>
            <DialogTitle>Child</DialogTitle>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>,
  );
  await screen.findByRole('dialog', { name: 'Parent' });
  rerender(
    <Dialog open>
      <DialogContent>
        <DialogTitle>Parent</DialogTitle>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Child</DialogTitle>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>,
  );

  const child = await screen.findByRole('dialog', { name: 'Child' });
  const parent = screen.getByRole('dialog', { name: 'Parent', hidden: true });
  await waitFor(() => expect(portalOf(parent)).toHaveAttribute('aria-hidden', 'true'));
  expect(portalOf(child)).not.toHaveAttribute('aria-hidden');
});

it('keeps a discard dialog covered while a sheet above it is open', async () => {
  const modals = (sheetOpen: boolean) => (
    <>
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogTitle>Discard Changes?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
      <Sheet open={sheetOpen}>
        <SheetContent>
          <SheetTitle>Sidebar</SheetTitle>
        </SheetContent>
      </Sheet>
    </>
  );
  const { rerender } = render(modals(false));
  const discard = await screen.findByRole('alertdialog', { name: 'Discard Changes?' });
  rerender(modals(true));

  await screen.findByRole('dialog', { name: 'Sidebar' });
  await waitFor(() => expect(portalOf(discard)).toHaveAttribute('aria-hidden', 'true'));

  rerender(modals(false));
  expect(await screen.findByRole('alertdialog', { name: 'Discard Changes?' })).toBeVisible();
});
