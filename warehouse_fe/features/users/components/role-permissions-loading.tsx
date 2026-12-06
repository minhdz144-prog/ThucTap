import { Card } from '@/components/ui/card';

export function RolePermissionsLoading() {
  return (
    <div role="status" aria-label="Đang tải vai trò và quyền…" className="space-y-3">
      <span className="sr-only">Đang tải vai trò và quyền…</span>
      <Card surface="theme" className="space-y-3 p-5" aria-hidden="true">
        <div className="h-5 w-1/2 rounded bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-2/3 rounded bg-muted motion-safe:animate-pulse" />
        <div className="h-10 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
      </Card>
      {[0, 1, 2].map((item) => (
        <Card key={item} aria-hidden="true" surface="theme" className="h-20 p-5">
          <div className="h-4 w-1/3 rounded bg-muted motion-safe:animate-pulse" />
        </Card>
      ))}
    </div>
  );
}
