import { create } from 'zustand';

export interface ConfirmDialogOptions {
  id?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  signal?: AbortSignal;
}

interface Confirmation {
  id: string;
  message: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive: boolean;
  decide: (confirmed: boolean) => void;
}

/** One shared modal; each decision authorizes only the request that opened it. */
export const useConfirmDialogStore = create<{ confirmation: Confirmation | null }>(() => ({
  confirmation: null,
}));

export function showConfirmDialog(
  message: string,
  options: ConfirmDialogOptions = {}
): Promise<boolean> {
  if (!message.trim() || options.signal?.aborted || useConfirmDialogStore.getState().confirmation)
    return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const decide = (confirmed: boolean) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', abort);
      useConfirmDialogStore.setState({ confirmation: null });
      resolve(confirmed);
    };
    const abort = () => decide(false);
    options.signal?.addEventListener('abort', abort, { once: true });
    useConfirmDialogStore.setState({
      confirmation: {
        id: options.id ?? message,
        message,
        description: options.description,
        confirmLabel: options.confirmLabel ?? 'Xác nhận',
        cancelLabel: options.cancelLabel ?? 'Hủy',
        destructive: options.destructive ?? false,
        decide,
      },
    });
  });
}
