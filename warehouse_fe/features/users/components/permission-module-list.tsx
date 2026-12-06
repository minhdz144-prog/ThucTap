import { Card } from '@/components/ui/card';
import { MODULE_FILTER, MODULE_ACCESS_LABELS } from '@/constants';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { type PermissionModule } from '@/features/users/utils/permission-modules';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, Minus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface PermissionModuleListProps {
  groups: PermissionModule[];
  expandMatches?: boolean;
  onTogglePermission?: (code: string) => void;
  disabled?: boolean;
}

export function PermissionModuleList({
  groups,
  expandMatches = false,
  onTogglePermission,
  disabled,
}: PermissionModuleListProps) {
  return (
    <div className="space-y-3">
      {groups.map((group, index) => (
        <PermissionModuleGroup
          key={group.module}
          group={group}
          initiallyExpanded={expandMatches || groups.length <= 4 || index === 0}
          onTogglePermission={onTogglePermission}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

function PermissionModuleGroup({
  group,
  initiallyExpanded,
  onTogglePermission,
  disabled,
}: {
  group: PermissionModule;
  initiallyExpanded: boolean;
  onTogglePermission?: (code: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const panelId = useId();
  const headingId = useId();
  return (
    <Card as="section" surface="theme" className="overflow-hidden">
      <h3>
        <Button
          variant="plain"
          type="button"
          id={headingId}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((current) => !current)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5"
        >
          <ChevronDown
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              !expanded && '-rotate-90'
            )}
          />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-sm font-semibold text-foreground">
              {group.module}
            </span>
            <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
              {t(group.label)}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span
              className={cn(
                'hidden rounded-md px-2 py-1 text-xs font-medium sm:inline-flex',
                group.access === MODULE_FILTER.FULL
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted text-muted-foreground'
              )}
            >
              {t(MODULE_ACCESS_LABELS[group.access])}
            </span>
            <span className="text-right">
              <span className="block text-sm font-semibold tabular-nums text-foreground">
                {group.grantedCount}{' '}
                <span className="font-normal text-muted-foreground">/ {group.totalCount}</span>
              </span>
              <span className="sr-only">
                {t('quyền được cấp')} · {t(MODULE_ACCESS_LABELS[group.access])}
              </span>
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">
                {t(MODULE_ACCESS_LABELS[group.access])}
              </span>
            </span>
          </span>
        </Button>
      </h3>
      <div id={panelId} aria-labelledby={headingId} hidden={!expanded}>
        <ul className="grid grid-cols-1 gap-2 border-t border-border p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-4 xl:grid-cols-6">
          {group.actions.map(({ permission, label, granted }) => (
            <li key={permission.code}>
              {onTogglePermission ? (
                <label
                  title={permission.description ?? permission.code}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm transition hover:bg-muted/40',
                    granted ? 'border-primary/20 bg-primary/5' : 'border-border',
                    disabled && 'cursor-not-allowed opacity-60'
                  )}
                >
                  <Checkbox
                    checked={granted}
                    disabled={disabled}
                    onChange={() => onTogglePermission(permission.code)}
                    aria-label={`${t(label)} · ${group.module} (${permission.code})`}
                    className="shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  />
                  <span className="min-w-0 break-words text-foreground">{t(label)}</span>
                  <span className="sr-only">{permission.description}</span>
                </label>
              ) : (
                <div
                  title={[permission.code, permission.description].filter(Boolean).join(' — ')}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-2 sm:flex-col sm:justify-center sm:gap-2"
                >
                  <span className="min-w-0 break-words text-sm text-foreground sm:text-center">
                    {t(label)}
                  </span>
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-md',
                      granted ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
                    )}
                  >
                    {granted ? (
                      <Check aria-hidden="true" className="size-4" />
                    ) : (
                      <Minus aria-hidden="true" className="size-4" />
                    )}
                    <span className="sr-only">
                      {t(granted ? 'Được cấp' : 'Chưa được cấp')} · {permission.code}
                    </span>
                  </span>
                  <span className="sr-only">{permission.description}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
