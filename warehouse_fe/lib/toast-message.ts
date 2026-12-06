import { toast, type ExternalToast } from 'sonner';
import { i18n } from '@/lib/i18n';

export type ToastMessageType = 'success' | 'error' | 'warning' | 'info';

// Sonner owns rendering, accessibility, dismissal and timers. A stable ID keeps
// the API interceptor and a feature from stacking the same notification.
export function showToastMessage(type: ToastMessageType, message: string, options?: ExternalToast) {
  if (!message.trim()) return;
  return toast[type](i18n.t(message), {
    ...options,
    id: options?.id ?? `${type}:${message}`,
  });
}
