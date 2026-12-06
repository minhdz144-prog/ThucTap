'use client';
import { useRef, useState, useEffect, useCallback } from 'react';
import { ORDER_STATUS } from '@/constants';
import { outboundWorkflowTab, type OutboundDetailTab } from '../utils/outbound-tabs';
import type { useOutboundDetail } from './use-outbound-detail';

export function useOutboundNavigation(
  detail: ReturnType<typeof useOutboundDetail>,
  linkedTab?: OutboundDetailTab,
  onTabChange?: (tab: OutboundDetailTab) => void,
  onChanged?: () => void
) {
  const { order, actions, bodyRef, resource } = detail;
  const [tabSelection, setTabSelection] = useState<{
    status: string;
    tab: OutboundDetailTab;
  } | null>(null);
  const workflowTab = outboundWorkflowTab(order?.status);
  const activeTab =
    linkedTab ??
    (tabSelection && tabSelection.status === order?.status ? tabSelection.tab : workflowTab);
  const selectTab = (tab: OutboundDetailTab) => {
    if (order && !actions.busy) {
      setTabSelection({ status: order.status, tab });
      onTabChange?.(tab);
    }
  };
  const lastStatus = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (order && lastStatus.current && lastStatus.current !== order.status)
      onTabChange?.(outboundWorkflowTab(order.status));
    lastStatus.current = order?.status;
  }, [order, onTabChange]);
  const terminal =
    order?.status === ORDER_STATUS.SHIPPED || order?.status === ORDER_STATUS.CANCELLED;

  function reload() {
    onChanged?.();
    void resource.reload();
  }

  function continueWorkflow() {
    if (activeTab !== workflowTab) {
      selectTab(workflowTab);
      return;
    }
    const enabledAction = bodyRef.current?.querySelector<HTMLButtonElement>(
      '[role=tabpanel]:not([hidden]) [data-outbound-next-action]:not(:disabled)'
    );
    if (enabledAction) {
      enabledAction.scrollIntoView({ behavior: 'smooth', block: 'center' });
      enabledAction.focus({ preventScroll: true });
      enabledAction.click();
      return;
    }
    const pendingAction = bodyRef.current?.querySelector<HTMLButtonElement>(
      '[role=tabpanel]:not([hidden]) [data-outbound-next-action]'
    );
    pendingAction?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pendingAction?.focus({ preventScroll: true });
  }

  const weightRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef(false);
  const focusWeight = useCallback(() => {
    if (!pendingFocus.current || weightRef.current?.closest('[hidden]')) return;
    const input = weightRef.current?.querySelector<HTMLInputElement>('[data-catch-weight-input]');
    if (input) {
      input.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input.focus({ preventScroll: true });
      pendingFocus.current = false;
    }
  }, []);
  useEffect(() => {
    if (activeTab === 'allocation') focusWeight();
  }, [activeTab, focusWeight]);
  function goToWeight() {
    if (actions.busy) return;
    pendingFocus.current = true;
    selectTab('allocation');
    requestAnimationFrame(focusWeight);
  }
  return {
    activeTab,
    selectTab,
    reload,
    continueWorkflow,
    terminal,
    weightRef,
    goToWeight,
    backToPacking: () => selectTab('packing'),
  };
}
