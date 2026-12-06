'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { identifierText } from '@/lib/numeric-contract';
export function useLocationNavigation(warehouseId?: number) {
  const params = useSearchParams(),
    router = useRouter(),
    pathname = usePathname();
  let selectedId: number | null = null;
  const raw = params.get('loc');
  if (params.get('wh') === String(warehouseId) && raw) {
    try {
      const exact = identifierText(raw);
      if (BigInt(exact) <= BigInt(Number.MAX_SAFE_INTEGER)) selectedId = Number(exact);
    } catch {
      /* Invalid URL selection. */
    }
  }
  return {
    selectedId,
    clear: () => {
      if (!raw) return;
      const next = new URLSearchParams(params);
      next.delete('loc');
      router.push(`${pathname}${next.size ? `?${next}` : ''}`, { scroll: false });
    },
    select: (id: number) => {
      if (warehouseId === undefined) return;
      const next = new URLSearchParams(params);
      next.set('wh', String(warehouseId));
      next.set('loc', identifierText(id));
      router.push(`${pathname}?${next}`, { scroll: false });
    },
  };
}
