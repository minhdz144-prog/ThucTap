import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Compact record layout shared by mobile and tablet table rows. */
export function RecordSummary({
  title,
  subtitle,
  avatar,
  badges,
  status,
  actions,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  avatar?: ReactNode;
  badges?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2 text-sm">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {avatar && <div className="shrink-0">{avatar}</div>}
          <div className="min-w-0 [overflow-wrap:anywhere]">
            {badges && <div className="mb-1 flex flex-wrap gap-1.5">{badges}</div>}
            <div className="font-semibold leading-5 text-[#26332B]">{title}</div>
            {subtitle && <p className="mt-0.5 text-xs text-[#77827B]">{subtitle}</p>}
            {status && <div className="mt-1 flex flex-wrap gap-1.5">{status}</div>}
          </div>
        </div>
        {actions && (
          <div className="flex max-w-[45%] shrink-0 flex-wrap items-center justify-end gap-1">
            {actions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

export function RecordSummaryBody({
  fields,
  metrics = [],
}: {
  fields: Array<{ label: string; value: ReactNode }>;
  metrics?: Array<{ label: string; value: ReactNode; tone?: 'success' | 'danger' }>;
}) {
  return (
    <div
      className={cn(
        'grid min-w-0 gap-2',
        metrics.length > 0 && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]'
      )}
    >
      <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-start gap-x-2 gap-y-1 text-xs">
        {fields.map(({ label, value }) => (
          <div key={label} className="contents">
            <dt className="text-[#77827B]">{label}</dt>
            <dd className="min-w-0 text-[#425047] [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      {metrics.length > 0 && (
        <dl
          className={cn(
            'grid min-w-0 divide-x divide-[#DDE3DF] self-start rounded-lg bg-[#F2F6F4] py-2.5',
            metrics.length === 1
              ? 'grid-cols-1'
              : metrics.length === 2
                ? 'grid-cols-2'
                : 'grid-cols-3'
          )}
        >
          {metrics.map(({ label, value, tone }) => (
            <div key={label} className="min-w-0 px-2 text-center">
              <dt className="text-[11px] text-[#77827B]">{label}</dt>
              <dd
                className={cn(
                  'mt-1 break-words text-base font-semibold tabular-nums text-[#26332B]',
                  tone === 'success' && 'text-[#21744F]',
                  tone === 'danger' && 'text-[#A33A2B]'
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
