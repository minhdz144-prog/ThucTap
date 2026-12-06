'use client';
import { useOutboundDetail } from '../hooks/use-outbound-detail';
import { OutboundSchedulePanel } from './outbound-schedule-panel';
import { OperationAssignmentContent } from '@/features/operations/components/operation-assignment-panel';
import { useOperationAssignment } from '@/features/operations/hooks/use-operation-assignment';
import { useOutboundNavigation } from '../hooks/use-outbound-navigation';
import { TabBar } from '@/components/ui/tab-bar';
import { type OutboundDetailTab } from '../utils/outbound-tabs';
import { Clock3, StickyNote, UserRound } from 'lucide-react';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { StatusBadge } from '@/components/common/status-badge';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  LOCALE,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  PERMISSION,
  PICK_TASK_STATUS,
} from '@/constants';
import { OutboundAllocationPanel } from './outbound-allocation-panel';
import { OutboundPickingPanel } from './outbound-picking-panel';
import { OutboundPackingPanel } from './outbound-packing-panel';
import { OutboundOrderActions } from './outbound-order-actions';
import { OutboundProgressStepper } from './outbound-progress-stepper';
import { OutboundStockDetails } from './outbound-stock-details';

export function OutboundDetailDialog({
  id,
  warehouseId,
  onClose,
  linkedTab,
  onTabChange,
  onChanged,
}: {
  id: number;
  warehouseId: number;
  onClose: () => void;
  linkedTab?: OutboundDetailTab;
  onTabChange?: (tab: OutboundDetailTab) => void;
  onChanged: () => void;
}) {
  const { can, bodyRef, resource, actions, options, order } = useOutboundDetail({
    id,
    warehouseId,
    onChanged,
  });

  const navigation = useOutboundNavigation(
    { can, bodyRef, resource, actions, options, order },
    linkedTab,
    onTabChange,
    onChanged
  );
  const { activeTab, selectTab, reload, continueWorkflow, terminal } = navigation;
  const pickingApproval = useOperationAssignment(
    'OUTBOUND',
    id,
    warehouseId,
    JSON.stringify(order ?? null)
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !actions.busy) onClose();
      }}
    >
      <DialogContent className="grid h-[calc(100dvh-2rem)] max-h-[92dvh] max-w-6xl grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden bg-[#F6F8F7] p-0 sm:p-0">
        <header className="border-b border-[#E1E6E3] bg-white px-4 py-4 pr-14 sm:px-5 sm:pr-14">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="min-w-0 pr-0 text-lg text-[#1F2D25] sm:text-xl">
              {order?.orderNo ?? 'Chi tiết đơn xuất'}
            </DialogTitle>
            {order && <StatusBadge status={ORDER_STATUS_LABELS[order.status]} />}
          </div>
          <DialogDescription className="mt-1 text-[#647068]">
            {order?.customerName ?? 'Đang đọc đơn từ backend.'}
          </DialogDescription>
        </header>

        <div
          ref={bodyRef}
          className="min-h-0 min-w-0 space-y-3 overflow-y-auto p-4 [overflow-wrap:anywhere] sm:p-3"
        >
          {actions.error && <WorkflowFeedback error={actions.error} />}
          {actions.success && <WorkflowFeedback success={actions.success} />}
          {resource.error && <WorkflowFeedback error={resource.error} />}
          {resource.loading && <p className="text-sm text-[#647068]">Đang tải đơn…</p>}
          {!can(PERMISSION.OUTBOUND.READ) && <p>Bạn chưa có quyền xem đơn xuất.</p>}

          {order && (
            <>
              <OutboundProgressStepper
                status={order.status}
                selectedTab={activeTab}
                disabled={actions.busy}
                onStepClick={selectTab}
              />
              <TabBar<OutboundDetailTab>
                idPrefix={`outbound-detail-${id}`}
                label="Các bước xử lý đơn xuất"
                value={activeTab}
                disabled={actions.busy}
                items={[
                  { value: 'overview', label: 'Thông tin đơn' },
                  { value: 'allocation', label: 'Phân bổ & tồn' },
                  { value: 'picking', label: 'Soạn hàng' },
                  { value: 'packing', label: 'Đóng gói & xuất' },
                ]}
                onValueChange={selectTab}
              />
              <div
                role="tabpanel"
                id={`outbound-detail-${id}-panel-overview`}
                aria-labelledby={`outbound-detail-${id}-tab-overview`}
                hidden={activeTab !== 'overview'}
                className="space-y-3"
              >
                <OutboundSchedulePanel
                  key={`${order.id}:${order.deliveryDate}:${order.pickingDueAt}`}
                  order={order}
                  actions={actions}
                />
                <Card as="section" className="p-4 sm:p-3" shadow="subtle">
                  <dl className="grid gap-4 md:grid-cols-2">
                    <div className="flex min-w-0 gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#EEF5F1] text-[#21744F]">
                        <UserRound aria-hidden="true" className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <dt className="text-xs font-semibold tracking-wide text-[#77827B] uppercase">
                          Giao đến
                        </dt>
                        <dd className="mt-1 font-medium text-[#26332B]">{order.shippingAddress}</dd>
                        <p className="mt-0.5 text-sm text-[#77827B]">
                          {order.customerName} · {order.customerPhone || 'Chưa có điện thoại'}
                        </p>
                      </div>
                    </div>
                    <div className="flex min-w-0 gap-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#EEF5F1] text-[#21744F]">
                        <Clock3 aria-hidden="true" className="size-4" />
                      </span>
                      <div>
                        <dt className="text-xs font-semibold tracking-wide text-[#77827B] uppercase">
                          Hẹn giao
                        </dt>
                        <dd className="mt-1 font-medium text-[#26332B]">
                          {order.deliveryDate
                            ? new Date(order.deliveryDate).toLocaleString(LOCALE.VI)
                            : 'Chưa có lịch giao'}
                        </dd>
                      </div>
                    </div>
                    {order.note && (
                      <div className="flex gap-3 md:col-span-2">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#F2F4F3] text-[#647068]">
                          <StickyNote aria-hidden="true" className="size-4" />
                        </span>
                        <div>
                          <dt className="text-xs font-semibold tracking-wide text-[#77827B] uppercase">
                            Ghi chú
                          </dt>
                          <dd className="mt-1 text-sm text-[#26332B]">{order.note}</dd>
                        </div>
                      </div>
                    )}
                  </dl>
                </Card>
              </div>
              <div
                role="tabpanel"
                id={`outbound-detail-${id}-panel-allocation`}
                aria-labelledby={`outbound-detail-${id}-tab-allocation`}
                hidden={activeTab !== 'allocation'}
                className="space-y-3"
              >
                {(options.skus.error || options.locations.error) && (
                  <WorkflowFeedback
                    error={
                      'Không tải được lựa chọn SKU/ô tập kết: ' +
                      (options.skus.error || options.locations.error)
                    }
                    onRetry={() => {
                      void options.skus.reload();
                      void options.locations.reload();
                    }}
                  />
                )}
                {!can(PERMISSION.LOCATION.READ) && can(PERMISSION.OUTBOUND.PICK) && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Cần quyền xem vị trí để chọn ô tập kết khi xác nhận soạn.
                  </p>
                )}
                {options.locations.data &&
                  options.staging.length === 0 &&
                  order.pickTask?.status === PICK_TASK_STATUS.IN_PROGRESS && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Kho chưa có ô tập kết đang hoạt động để xác nhận soạn.
                    </p>
                  )}

                <OutboundAllocationPanel
                  order={order}
                  actions={actions}
                  skus={options.activeSkus}
                />
                <OutboundStockDetails
                  key={JSON.stringify(order)}
                  order={order}
                  actions={actions}
                  weightRef={navigation.weightRef}
                  onBackToPacking={navigation.backToPacking}
                />
              </div>
              <div
                role="tabpanel"
                id={`outbound-detail-${id}-panel-picking`}
                aria-labelledby={`outbound-detail-${id}-tab-picking`}
                hidden={activeTab !== 'picking'}
                className="space-y-3"
              >
                <OperationAssignmentContent
                  type="OUTBOUND"
                  state={pickingApproval}
                  pickingStarted={order.pickTask?.status === PICK_TASK_STATUS.IN_PROGRESS}
                  completed={
                    order.status === ORDER_STATUS.SHIPPED || order.status === ORDER_STATUS.CANCELLED
                  }
                />
                {(options.skus.error || options.locations.error) && (
                  <WorkflowFeedback
                    error={
                      'Không tải được lựa chọn SKU/ô tập kết: ' +
                      (options.skus.error || options.locations.error)
                    }
                    onRetry={() => {
                      void options.skus.reload();
                      void options.locations.reload();
                    }}
                  />
                )}
                {!can(PERMISSION.LOCATION.READ) && can(PERMISSION.OUTBOUND.PICK) && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                    Cần quyền xem vị trí để chọn ô tập kết khi xác nhận soạn.
                  </p>
                )}
                {options.locations.data &&
                  options.staging.length === 0 &&
                  order.pickTask?.status === PICK_TASK_STATUS.IN_PROGRESS && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Kho chưa có ô tập kết đang hoạt động để xác nhận soạn.
                    </p>
                  )}

                <OutboundPickingPanel
                  order={order}
                  actions={actions}
                  staging={options.staging}
                  approval={pickingApproval.resource}
                />
              </div>
              <div
                role="tabpanel"
                id={`outbound-detail-${id}-panel-packing`}
                aria-labelledby={`outbound-detail-${id}-tab-packing`}
                hidden={activeTab !== 'packing'}
                className="space-y-3"
              >
                <OutboundPackingPanel
                  order={order}
                  actions={actions}
                  onEnterWeight={navigation.goToWeight}
                />
              </div>
            </>
          )}
        </div>

        {order && (
          <OutboundOrderActions
            order={order}
            actions={actions}
            onChanged={async () => {
              await resource.reload();
              onChanged();
            }}
            onReload={reload}
            onContinue={continueWorkflow}
            continueDisabled={resource.loading || terminal}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
