'use client';

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useConfirmDialogStore } from '@/stores/confirm-dialog.store';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

export function ConfirmDialog() {
  const confirmation = useConfirmDialogStore((state) => state.confirmation);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const { t } = useTranslation();
  useEffect(() => () => useConfirmDialogStore.getState().confirmation?.decide(false), []);
  if (!confirmation) return null;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) confirmation?.decide(false);
      }}
    >
      <DialogContent
        role="alertdialog"
        className="max-w-md"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          previousFocus.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          cancelButton.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          previousFocus.current?.focus();
        }}
      >
        <>
          <DialogHeader className="pr-6 text-left">
            <DialogTitle className="break-words leading-relaxed">
              {t(confirmation.message)}
            </DialogTitle>
            <DialogDescription className={confirmation.description ? 'leading-relaxed' : 'sr-only'}>
              {t(confirmation.description ?? 'Vui lòng xác nhận để tiếp tục.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button ref={cancelButton} variant="outline" onClick={() => confirmation.decide(false)}>
              {t(confirmation.cancelLabel)}
            </Button>
            <Button
              variant={confirmation.destructive ? 'dangerOutline' : 'primary'}
              onClick={() => confirmation.decide(true)}
            >
              {t(confirmation.confirmLabel)}
            </Button>
          </DialogFooter>
        </>
      </DialogContent>
    </Dialog>
  );
}
