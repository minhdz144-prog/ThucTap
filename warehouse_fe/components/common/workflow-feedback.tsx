'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { showToastMessage } from '@/lib/toast-message';
export function WorkflowFeedback({
  error,
  success,
  info,
  loading,
  onRetry,
}: {
  error?: string | null;
  success?: string | null;
  info?: string | null;
  loading?: boolean;
  onRetry?: () => void;
}) {
  useEffect(() => {
    if (error) showToastMessage('error', error);
  }, [error]);
  useEffect(() => {
    if (success) showToastMessage('success', success);
  }, [success]);
  useEffect(() => {
    if (info) showToastMessage('info', info);
  }, [info]);
  return (
    <>
      {loading && (
        <p role="status" className="my-3 text-sm">
          Đang tải…
        </p>
      )}
      {error && onRetry && (
        <Button type="button" variant="outline" className="my-3" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </>
  );
}
