import './storage.mjs';
import '@/lib/i18n';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toast } from 'sonner';
import { showConfirmDialog, useConfirmDialogStore } from '@/stores/confirm-dialog.store';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { rig } from './helpers/wms-rig.mjs';

for (const approved of [true, false]) {
  test(`modal confirmation resolves ${approved} and ignores late decisions`, async () => {
    toast.dismiss();
    const waiting = showConfirmDialog('Xác nhận thao tác?', {
      id: 'decision',
      description: 'Thông tin cần kiểm tra.',
    });
    const prompt = useConfirmDialogStore.getState().confirmation;
    assert.equal(prompt.description, 'Thông tin cần kiểm tra.');
    assert.equal(prompt.confirmLabel, 'Xác nhận');
    assert.equal(prompt.cancelLabel, 'Hủy');
    assert.equal(toast.getToasts().length, 0);
    prompt.decide(approved);
    prompt.decide(!approved);
    assert.equal(await waiting, approved);
    assert.equal(useConfirmDialogStore.getState().confirmation, null);
  });
}

test('a second prompt cannot replace or authorize another request; cancelled decisions can be retried', async () => {
  const first = showConfirmDialog('Xóa dữ liệu?', { id: 'duplicate' });
  const prompt = useConfirmDialogStore.getState().confirmation;
  assert.equal(await showConfirmDialog('Xóa dữ liệu?', { id: 'duplicate' }), false);
  assert.equal(await showConfirmDialog('Nhập tồn?', { id: 'another' }), false);
  assert.equal(useConfirmDialogStore.getState().confirmation, prompt);
  prompt.decide(false);
  assert.equal(await first, false);
  const retry = showConfirmDialog('Xóa dữ liệu?', { id: 'duplicate' });
  // A stale callback must not close a new confirmation.
  prompt.decide(true);
  assert.ok(useConfirmDialogStore.getState().confirmation);
  useConfirmDialogStore.getState().confirmation.decide(true);
  assert.equal(await retry, true);
});

test('aborted confirmation cancels and cannot execute a late action', async () => {
  const controller = new AbortController();
  const waiting = showConfirmDialog('Nhập tồn?', { signal: controller.signal });
  const prompt = useConfirmDialogStore.getState().confirmation;
  controller.abort();
  prompt.decide(true);
  assert.equal(await waiting, false);
  assert.equal(await showConfirmDialog('Nhập tồn?', { signal: controller.signal }), false);
  assert.equal(await showConfirmDialog('   '), false);
});

test('leaving a screen cancels its pending modal and keeps mutation handlers inactive', async () => {
  const state = rig(() => useConfirmDialog(), false);
  const confirm = state.render();
  const cleanup = state.effects()[0]();
  const waiting = confirm('Vô hiệu hóa?', { id: 'unmount' });
  const prompt = useConfirmDialogStore.getState().confirmation;
  cleanup();
  prompt.decide(true);
  assert.equal(await waiting, false);
});

test('a screen closed immediately after approval still rejects the pending operation', async () => {
  const state = rig(() => useConfirmDialog(), false);
  const confirm = state.render();
  const cleanup = state.effects()[0]();
  const waiting = confirm('Vô hiệu hóa?');
  useConfirmDialogStore.getState().confirmation.decide(true);
  cleanup();
  assert.equal(await waiting, false);
});

test('unmounting the global dialog host cancels an unresolved decision', async () => {
  const state = rig(() => ConfirmDialog(), false);
  assert.equal(state.render(), null);
  const cleanup = state.effects()[0]();
  const waiting = showConfirmDialog('Xác nhận thao tác?');
  cleanup();
  assert.equal(await waiting, false);
});

function find(element, type) {
  if (!element || typeof element !== 'object') return;
  if (element.type === type) return element;
  for (const child of [element.props?.children].flat()) {
    const found = find(child, type);
    if (found) return found;
  }
}

test('confirmation uses the shared dialog and buttons; closing the dialog cancels', async () => {
  const waiting = showConfirmDialog('Thu hồi vai trò này?', {
    confirmLabel: 'Thu hồi vai trò',
    cancelLabel: 'Quay lại',
    destructive: true,
  });
  const state = rig(() => ConfirmDialog(), false);
  const element = state.render();
  assert.equal(element.props.open, true);
  assert.equal(find(element, DialogContent).props.role, 'alertdialog');
  assert.equal(find(element, DialogTitle).props.children, 'Thu hồi vai trò này?');
  const buttons = find(element, DialogFooter).props.children;
  assert.ok(buttons.every((button) => button.type === Button));
  assert.equal(buttons[0].props.children, 'Quay lại');
  assert.equal(buttons[1].props.children, 'Thu hồi vai trò');
  assert.equal(buttons[1].props.variant, 'dangerOutline');
  element.props.onOpenChange(false);
  buttons[1].props.onClick();
  assert.equal(await waiting, false);
});
