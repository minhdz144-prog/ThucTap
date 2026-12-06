'use client';

import { useCallback, useState } from 'react';
import { showToastMessage } from '@/lib/toast-message';

// Keep the error available for form/retry state and announce every failed attempt,
// including repeated submissions with the same validation message.
export function useToastError<Empty extends null | undefined>(initial: Empty) {
  const [error, setError] = useState<string | Empty>(initial);
  const reportError = useCallback((message: string | Empty) => {
    setError(message);
    if (message) showToastMessage('error', message);
  }, []);
  return [error, reportError] as const;
}
