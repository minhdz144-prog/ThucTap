'use client';

import { PERMISSION, SHORTAGE_ACTION, ORDER_STATUS, ACTION_OUTCOME } from '@/constants';

import { useRef, useState } from 'react';
import { decimalText, positiveQuantityText, legacyIdentifierNumber } from '@/lib/numeric-contract';
import type { OutboundOrder, ShortageAction } from '../types/outbound.types';
import type { useOutboundAction } from '@/hooks/use-warehouse-action';
import { outboundService } from '../services/outbound.service';
import { reservePayload } from '../utils/outbound.utils';
type Actions = ReturnType<typeof useOutboundAction>;
export function useOutboundAllocation(order: OutboundOrder, actions: Actions) {
  const allocate = () =>
    actions.run(PERMISSION.OUTBOUND.ALLOCATE, 'Đã phân bổ FEFO.', () =>
      outboundService.allocate({ warehouseId: order.warehouseId, orderNo: order.orderNo })
    );
  const reserve = async () => {
    try {
      const payload = reservePayload(order);
      await actions.run(PERMISSION.OUTBOUND.RESERVE, 'Đã giữ hàng.', () =>
        outboundService.reserve(payload)
      );
    } catch (e) {
      actions.validationError(e);
    }
  };
  const release = () =>
    actions.run(PERMISSION.OUTBOUND.RELEASE, 'Đã giải phóng giữ hàng để phân bổ lại.', () =>
      outboundService.release(order.id, order.warehouseId)
    );
  return { allocate, reserve, release };
}
export function useOutboundShortage(
  order: OutboundOrder,
  lineId: number,
  skuId: number,
  actions: Actions
) {
  const [action, setAction] = useState<ShortageAction>(SHORTAGE_ACTION.SHORT_SHIP);
  const [substitute, setSubstitute] = useState('');
  const [equivalentFactor, setEquivalentFactor] = useState('1');
  const [customerConfirmation, setCustomerConfirmation] = useState('');
  const [substitutionReason, setSubstitutionReason] = useState('');
  const [customerConfirmedAt, setCustomerConfirmedAt] = useState('');
  const [note, setNote] = useState('');
  const [missingQuantity, setMissingQuantity] = useState('');
  const pendingRequest = useRef<{ key: string; payload: string } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const submit = async () => {
    if (action === SHORTAGE_ACTION.SUBSTITUTION && !substitute) {
      actions.validationError(new Error('Chọn SKU thay thế.'));
      return;
    }
    let payload;
    try {
      const replacing = action === SHORTAGE_ACTION.SUBSTITUTION;
      const factor = replacing ? decimalText(equivalentFactor, 6) : undefined;
      if (
        replacing &&
        (!factor ||
          factor === '0' ||
          factor.startsWith('-') ||
          !customerConfirmation.trim() ||
          !substitutionReason.trim() ||
          !customerConfirmedAt)
      )
        throw new Error('Nhập hệ số dương, lý do và xác nhận khách hàng kèm thời điểm.');
      const confirmedAt = replacing ? new Date(customerConfirmedAt) : null;
      if (confirmedAt && (!Number.isFinite(confirmedAt.getTime()) || confirmedAt > new Date()))
        throw new Error('Thời điểm xác nhận không hợp lệ hoặc ở tương lai.');
      payload = {
        warehouseId: order.warehouseId,
        orderNo: order.orderNo,
        lineId,
        skuId,
        action,
        substituteSkuId: replacing ? legacyIdentifierNumber(substitute) : undefined,
        note: note.trim() || undefined,
        missingQuantity:
          order.status === ORDER_STATUS.PICKING ? positiveQuantityText(missingQuantity) : undefined,
        equivalentFactor: factor,
        customerConfirmation: replacing ? customerConfirmation.trim() : undefined,
        substitutionReason: replacing ? substitutionReason.trim() : undefined,
        customerConfirmedAt: confirmedAt?.toISOString(),
      };
    } catch (error) {
      return actions.validationError(error);
    }
    const identity = JSON.stringify(payload);
    if (uncertain && pendingRequest.current?.payload !== identity)
      return actions.validationError(
        new Error('Kiểm tra lại đơn trước khi thay đổi yêu cầu đang chờ xác minh.')
      );
    if (!pendingRequest.current || pendingRequest.current.payload !== identity)
      pendingRequest.current = { key: crypto.randomUUID(), payload: identity };
    const outcome = await actions.run(
      PERMISSION.OUTBOUND.CREATE,
      order.status === ORDER_STATUS.PICKING
        ? 'Đã xử lý phần thiếu và tạo yêu cầu điều chỉnh chờ duyệt.'
        : 'Đã lưu phương án thiếu hàng.',
      () => outboundService.handleShortage({ ...payload, requestKey: pendingRequest.current!.key }),
      true
    );
    setUncertain(outcome === ACTION_OUTCOME.UNKNOWN);
    if (outcome === ACTION_OUTCOME.SAVED) pendingRequest.current = null;
  };
  return {
    action,
    setAction,
    substitute,
    setSubstitute,
    note,
    setNote,
    missingQuantity,
    setMissingQuantity,
    equivalentFactor,
    setEquivalentFactor,
    customerConfirmation,
    setCustomerConfirmation,
    substitutionReason,
    setSubstitutionReason,
    customerConfirmedAt,
    setCustomerConfirmedAt,
    uncertain,
    submit,
  };
}
