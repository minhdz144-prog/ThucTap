'use client';
import { useMovementDocumentDetail } from '../hooks/use-movement-document-detail';
import { OperationAssignmentPanel } from '@/features/operations/components/operation-assignment-panel';
import { ArrowRight, ChevronRight, Copy, MapPin } from 'lucide-react';
import { MOVEMENT_STATUS, MOVEMENT_STATUS_LABELS, WORKFLOW_KIND } from '@/constants';
import { StatusBadge } from '@/components/common/status-badge';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { showToastMessage } from '@/lib/toast-message';
import { movementCanAct } from '../utils/movement-document';
import type { WorkflowKind } from '../types/warehouse-workflow.types';
import { MovementDocumentEditor } from './movement-document-editor';

export { truncateMovementCode } from '../utils/movement-display';
import { truncateMovementCode } from '../utils/movement-display';

export function LocationBreadcrumb({ path }: { path: string }) {
  const segments = path.split('/').filter(Boolean);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1" title={path}>
      {segments.map((segment, index) => (
        <span key={`${segment}-${index}`} className="contents">
          {index > 0 && (
            <ChevronRight aria-hidden="true" className="size-3 shrink-0 text-[#A0AAA4]" />
          )}
          <span className="max-w-full rounded bg-[#F3F5F4] px-1.5 py-0.5 text-xs leading-5 font-medium break-all text-[#647068]">
            {segment}
          </span>
        </span>
      ))}
    </span>
  );
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === MOVEMENT_STATUS.CONFIRMED) return 'success';
  if (status === MOVEMENT_STATUS.REQUESTED) return 'warning';
  if (status === MOVEMENT_STATUS.IN_PROGRESS) return 'info';
  if (status === MOVEMENT_STATUS.CANCELLED) return 'danger';
  return 'neutral';
}

export function MovementDocumentDetail({
  kind,
  warehouseId,
  id,
  onClose,
  onSaved,
}: {
  kind: WorkflowKind;
  warehouseId: number;
  id: number;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const {
    can,
    showActions,
    editing,
    setEditing,
    permission,
    createPermission,
    r,
    saved,
    document,
    a,
  } = useMovementDocumentDetail({ kind, warehouseId, id, onSaved });

  async function copyTaskNo() {
    if (!document) return;
    try {
      await navigator.clipboard.writeText(document.taskNo);
      showToastMessage('success', 'Đã sao chép mã phiếu.');
    } catch {
      showToastMessage('error', 'Không thể sao chép mã phiếu.');
    }
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !a.busy) onClose();
        }}
      >
        <DialogContent className="flex max-h-[90dvh] max-w-4xl flex-col gap-0 overflow-hidden bg-[#F7F9F8] p-0 sm:p-0">
          <header className="shrink-0 border-b border-[#E1E6E3] bg-white px-5 py-5 pr-14 sm:px-6 sm:pr-14">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle
                className="min-w-0 pr-0 text-lg text-[#1F2D25] sm:text-xl"
                title={document?.taskNo}
              >
                {document ? truncateMovementCode(document.taskNo) : 'Chi tiết phiếu cất hàng'}
              </DialogTitle>
              {document && (
                <IconButton
                  aria-label={`Sao chép mã phiếu ${document.taskNo}`}
                  title="Sao chép mã phiếu"
                  onClick={() => void copyTaskNo()}
                >
                  <Copy aria-hidden="true" className="size-4" />
                </IconButton>
              )}
              {document && (
                <StatusBadge
                  className="sm:ml-auto"
                  status={MOVEMENT_STATUS_LABELS[document.status] ?? document.status}
                  tone={statusTone(document.status)}
                />
              )}
            </div>
            <DialogDescription className="sr-only">
              Chi tiết mặt hàng và luồng vị trí của phiếu cất hàng.
            </DialogDescription>
          </header>

          <div className="min-h-0 min-w-0 space-y-3 overflow-y-auto p-4 sm:p-3 [overflow-wrap:anywhere] sm:p-4">
            <WorkflowFeedback
              error={r.error || a.error}
              success={a.success}
              loading={r.loading}
              onRetry={() => void r.reload()}
            />
            {document && (
              <>
                <OperationAssignmentPanel
                  type={kind === WORKFLOW_KIND.PUTAWAY ? 'PUTAWAY' : 'TRANSFER'}
                  id={document.id}
                  warehouseId={warehouseId}
                  completed={
                    document.status === MOVEMENT_STATUS.CONFIRMED ||
                    document.status === MOVEMENT_STATUS.CANCELLED
                  }
                />
                {document.note && (
                  <p className="rounded-lg border border-[#E1E6E3] bg-white px-4 py-3 text-sm text-[#647068]">
                    {document.note}
                  </p>
                )}
                <ol className="space-y-3" aria-label="Danh sách hàng cần cất">
                  {document.items.map((item, index) => {
                    const source = item.fromLocation.fullPath || item.fromLocation.code;
                    const destination = item.toLocation.fullPath || item.toLocation.code;
                    return (
                      <li key={item.id}>
                        <Card as="article" className="p-4 sm:p-3" shadow="subtle">
                          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF0EE] pb-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="rounded-md bg-[#F2F4F3] px-2 py-1 text-xs font-semibold text-[#77827B]">
                                #{String(index + 1).padStart(2, '0')}
                              </span>
                              <strong className="break-words text-[#26332B]">
                                {item.sku.skuCode} · {item.lot?.lotNo ?? 'Không lô'}
                              </strong>
                            </div>
                            <span className="text-sm font-semibold text-[#21744F]">
                              {item.requestedQuantity} {item.uom?.code ?? 'cơ sở'}
                              <span className="block text-right text-xs font-normal text-muted-foreground">
                                {item.quantity} cơ sở
                              </span>
                            </span>
                          </div>

                          <div className="mt-4 grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                            <div className="min-w-0 rounded-lg border border-[#E7EBE8] bg-[#FBFCFB] p-3">
                              <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#77827B] uppercase">
                                <MapPin aria-hidden="true" className="size-4 text-[#647068]" />
                                Vị trí nguồn
                              </div>
                              <LocationBreadcrumb path={source} />
                            </div>
                            <span className="grid size-8 place-items-center self-center rounded-full bg-[#E7F4ED] text-[#21744F] max-md:rotate-90 max-md:justify-self-center">
                              <ArrowRight aria-hidden="true" className="size-4" />
                              <span className="sr-only">Chuyển đến</span>
                            </span>
                            <div className="min-w-0 rounded-lg border border-[#DCE9E2] bg-[#F8FCFA] p-3">
                              <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-[#4F7863] uppercase">
                                <MapPin aria-hidden="true" className="size-4 text-[#21744F]" />
                                Vị trí đích
                              </div>
                              <LocationBreadcrumb path={destination} />
                            </div>
                          </div>
                        </Card>
                      </li>
                    );
                  })}
                </ol>

                {(showActions ||
                  (can(permission) && movementCanAct(document.status, 'confirm'))) && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-[#E1E6E3] pt-4">
                    {showActions && (
                      <>
                        <Button variant="outline" disabled={a.busy} onClick={() => void r.reload()}>
                          Tải lại phiếu
                        </Button>
                        {can(createPermission) && movementCanAct(document.status, 'edit') && (
                          <Button disabled={a.busy} onClick={() => setEditing(true)}>
                            Sửa phiếu
                          </Button>
                        )}
                        {can(permission) && movementCanAct(document.status, 'start') && (
                          <Button disabled={a.busy} onClick={() => void a.act('start')}>
                            Bắt đầu
                          </Button>
                        )}
                      </>
                    )}
                    {can(permission) && movementCanAct(document.status, 'confirm') && (
                      <Button disabled={a.busy} onClick={() => void a.act('confirm')}>
                        Xác nhận chuyển tồn
                      </Button>
                    )}
                    {showActions &&
                      can(createPermission) &&
                      movementCanAct(document.status, 'cancel') && (
                        <Button
                          variant="outline"
                          disabled={a.busy}
                          onClick={() => void a.act('cancel')}
                        >
                          Hủy phiếu
                        </Button>
                      )}
                  </div>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {showActions && editing && document && (
        <MovementDocumentEditor
          kind={kind}
          warehouseId={warehouseId}
          document={document}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await saved();
          }}
        />
      )}
    </>
  );
}
