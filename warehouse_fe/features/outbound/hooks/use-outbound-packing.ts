'use client';

import { PERMISSION, ACTION_OUTCOME, PACKAGE_STATUS } from '@/constants';

import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useWmsSession } from '@/features/auth/context/session-context';
import type { DispatchPayload, OutboundOrder } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { catchWeightView } from '../utils/catch-weight';
import { outboundService } from '../services/outbound.service';
import {
  pendingPackageKey,
  readPendingPackage,
  savePendingPackage,
} from '../utils/pending-package';
import { liveAllocations, packageRemaining, packPayload } from '../utils/outbound.utils';
export function useOutboundPacking(
  order: OutboundOrder,
  actions: ReturnType<typeof useOutboundAction>
) {
  const { can, user } = useWmsSession();
  const pendingKey = pendingPackageKey(user.id, order.warehouseId, order.orderNo);
  const [snapshot] = useState(() =>
    readPendingPackage(pendingKey, order.warehouseId, order.orderNo)
  );
  const dispatchMutation = useMutation({ mutationFn: outboundService.dispatch, retry: false });
  const [values, setValues] = useState<Record<string, string>>(snapshot?.values ?? {});
  const [packageNo, setPackageNo] = useState(
    () => snapshot?.packageNo ?? `PKG-${crypto.randomUUID()}`
  );
  const [weight, setWeight] = useState(snapshot?.weight ?? '');
  const [label, setLabel] = useState(snapshot?.label ?? '');
  const [carrier, setCarrier] = useState(order.carrierName ?? '');
  const [tracking, setTracking] = useState(order.trackingNumber ?? '');
  const [uncertain, setUncertain] = useState(Boolean(snapshot));
  const [selectedPackages, setSelectedPackages] = useState<string[]>([]);
  const [dispatchUncertain, setDispatchUncertain] = useState(false);
  const pendingDispatch = useRef<DispatchPayload | null>(null);
  const packageUncertain = useRef(Boolean(snapshot));
  const packageSubmitting = useRef(false);
  const resolvedPackage = uncertain && order.packages.some((pack) => pack.packageNo === packageNo);
  const recoverPackage = () => {
    if (!resolvedPackage || actions.busy) return;
    savePendingPackage(pendingKey);
    packageUncertain.current = false;
    setUncertain(false);
    setPackageNo(`PKG-${crypto.randomUUID()}`);
    setValues({});
    setWeight('');
    setLabel('');
  };
  const togglePackage = (id: string) => {
    if (actions.busy || dispatchUncertain) return;
    setSelectedPackages((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  };
  const rows = liveAllocations(order).filter((a) => packageRemaining(order, a) > 0);
  async function createPackage() {
    if (packageUncertain.current || packageSubmitting.current || actions.busy) return;
    packageSubmitting.current = true;
    try {
      const payload = packPayload(order, values, packageNo, weight, label);
      const outcome = await actions.run(PERMISSION.OUTBOUND.PICK, 'Đã tạo kiện nháp.', () =>
        outboundService.pack(payload)
      );
      if (outcome === ACTION_OUTCOME.UNKNOWN) {
        savePendingPackage(pendingKey, {
          warehouseId: order.warehouseId,
          orderNo: order.orderNo,
          packageNo,
          values,
          weight,
          label,
        });
        packageUncertain.current = true;
        setUncertain(true);
      }
      if (outcome === ACTION_OUTCOME.SAVED) {
        savePendingPackage(pendingKey);
        setPackageNo(`PKG-${crypto.randomUUID()}`);
        setValues({});
        setWeight('');
        setLabel('');
      }
    } catch (e) {
      actions.validationError(e);
    } finally {
      packageSubmitting.current = false;
    }
  }

  const confirmPack = (id: number) =>
    actions.run(PERMISSION.OUTBOUND.PICK, 'Đã xác nhận kiện.', () =>
      outboundService.confirmPack(id, order.warehouseId)
    );
  const cancelPack = (id: number) =>
    actions.run(PERMISSION.OUTBOUND.PICK, 'Đã hủy kiện nháp.', () =>
      outboundService.cancelPack(id, order.warehouseId)
    );
  const ship = async () => {
    try {
      let payload = pendingDispatch.current;
      if (!payload) {
        const ids = selectedPackages.filter((id) =>
          order.packages.some(
            (pack) => String(pack.id) === id && pack.status === PACKAGE_STATUS.PACKED
          )
        );
        if (!ids.length) throw new Error('Chọn ít nhất một kiện đã xác nhận để xuất.');
        if (!carrier.trim()) throw new Error('Nhập nhà vận chuyển.');
        payload = {
          warehouseId: String(order.warehouseId),
          orderNo: order.orderNo,
          requestId: crypto.randomUUID(),
          packageIds: [...ids].sort(),
          carrierName: carrier.trim(),
          trackingNumber: tracking.trim() || undefined,
        };
        pendingDispatch.current = payload;
      }
      const outcome = await actions.run(
        PERMISSION.OUTBOUND.SHIP,
        'Đã xuất các kiện đã chọn.',
        () => dispatchMutation.mutateAsync(payload!),
        true
      );
      if (outcome === ACTION_OUTCOME.UNKNOWN) setDispatchUncertain(true);
      if (
        outcome === ACTION_OUTCOME.SAVED ||
        outcome === ACTION_OUTCOME.REJECTED ||
        (outcome === ACTION_OUTCOME.BLOCKED && !dispatchUncertain)
      ) {
        pendingDispatch.current = null;
        setDispatchUncertain(false);
        if (outcome === ACTION_OUTCOME.SAVED) setSelectedPackages([]);
      }
    } catch (error) {
      actions.validationError(error);
    }
  };
  return {
    catchWeight: catchWeightView(order, can),
    can,
    values,
    setValues,
    packageNo,
    setPackageNo,
    weight,
    setWeight,
    label,
    setLabel,
    carrier,
    setCarrier,
    tracking,
    setTracking,
    uncertain,
    resolvedPackage,
    recoverPackage,
    rows,
    createPackage,
    confirmPack,
    cancelPack,
    ship,
    selectedPackages,
    togglePackage,
    dispatchUncertain,
  };
}
