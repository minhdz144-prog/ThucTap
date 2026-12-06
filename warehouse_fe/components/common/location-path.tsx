import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Full bin path, wrapping between segments rather than hiding operational codes. */
export function LocationPath({ path, className }: { path: string; className?: string }) {
  const segments = path.split('/').filter(Boolean);
  return (
    <div
      aria-label={path}
      className={cn('flex min-w-0 flex-wrap items-center gap-1 text-xs', className)}
    >
      {segments.map((segment, index) => (
        <span key={`${index}:${segment}`} className="inline-flex min-w-0 items-center gap-1">
          {index > 0 && (
            <ChevronRight aria-hidden className="size-3 shrink-0 text-muted-foreground" />
          )}
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground break-all whitespace-normal">
            {segment}
          </span>
        </span>
      ))}
    </div>
  );
}
