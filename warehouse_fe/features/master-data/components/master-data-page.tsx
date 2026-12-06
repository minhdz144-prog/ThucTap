'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { Card } from '@/components/ui/card';

import { type MasterDataTab, MASTER_DATA_TAB, PERMISSION, FILTER_LABEL } from '@/constants';

import { Button } from '@/components/ui/button';
import { TabBar } from '@/components/ui/tab-bar';
import { PageHeading } from '@/components/common/page-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { FilterBar } from '@/components/common/filter-bar';
import { BarcodeDialog } from '@/features/master-data/components/barcode-dialog';
import { CatalogManagementSection } from '@/features/master-data/components/catalog-management-section';
import { SkuDialog } from '@/features/master-data/components/sku-dialog';
import { SkuTable } from '@/features/master-data/components/sku-table';
import { useMasterDataPage } from '@/features/master-data/hooks/use-master-data-page';
import { useCatalogManagement } from '@/features/master-data/hooks/use-catalog-management';
import { Barcode, Plus } from 'lucide-react';
import { useState } from 'react';
import { LookupTools } from './lookup-tools';
import { MasterDataEmptyState } from './master-data-empty-state';

export function MasterDataPage() {
  const [selectedTab, setSelectedTab] = useState<MasterDataTab>(MASTER_DATA_TAB.CATEGORY);
  const {
    can,
    skus,
    query,
    setQuery,
    categoryId,
    setCategoryId,
    loading,
    error,
    readError,
    skuDialog,
    setSkuDialog,
    barcodeDialog,
    setBarcodeDialog,
    load,
    categoryOptions,
    visibleSkus,
    categories,
    uoms,
    catalogLoading,
    catalogError,
  } = useMasterDataPage();
  const categoryCatalog = useCatalogManagement(MASTER_DATA_TAB.CATEGORY, load);
  const uomCatalog = useCatalogManagement(MASTER_DATA_TAB.UOM, load);
  const tabs = [
    {
      id: MASTER_DATA_TAB.CATEGORY,
      label: 'Phân loại nông sản',
      createLabel: 'Thêm phân loại nông sản',
      createPermission: PERMISSION.CATEGORY.CREATE,
      onCreate: categoryCatalog.openCreate,
      visible: [
        PERMISSION.CATEGORY.READ,
        PERMISSION.CATEGORY.CREATE,
        PERMISSION.CATEGORY.UPDATE,
        PERMISSION.CATEGORY.DELETE,
      ].some(can),
    },
    {
      id: MASTER_DATA_TAB.UOM,
      label: 'Đơn vị tính',
      createLabel: 'Thêm đơn vị tính',
      createPermission: PERMISSION.UOM.CREATE,
      onCreate: uomCatalog.openCreate,
      visible: [
        PERMISSION.UOM.READ,
        PERMISSION.UOM.CREATE,
        PERMISSION.UOM.UPDATE,
        PERMISSION.UOM.DELETE,
      ].some(can),
    },
    {
      id: MASTER_DATA_TAB.SKU,
      label: 'Sản phẩm & mã vạch',
      createLabel: 'Thêm SKU',
      createPermission: PERMISSION.SKU.CREATE,
      onCreate: () => void setSkuDialog({ open: true }),
      visible: [
        PERMISSION.SKU.READ,
        PERMISSION.SKU.CREATE,
        PERMISSION.SKU.UPDATE,
        PERMISSION.BARCODE.CREATE,
      ].some(can),
    },
  ].filter((tab) => tab.visible);
  const activeTab = tabs.some((tab) => tab.id === selectedTab) ? selectedTab : tabs[0]?.id;
  const active = tabs.find((tab) => tab.id === activeTab);
  return (
    <>
      <PageHeading
        eyebrow="Danh mục"
        title="Danh mục hàng hóa"
        description="Quản lý thông tin dùng chung của hệ thống: sản phẩm, phân loại nông sản và đơn vị tính."
        action={
          active ? (
            <PrimaryButton
              className="w-full shrink-0 sm:w-auto"
              disabled={!can(active.createPermission)}
              title={
                !can(active.createPermission)
                  ? `Bạn chưa có quyền ${active.createLabel.toLocaleLowerCase('vi')}`
                  : undefined
              }
              onClick={active.onCreate}
            >
              <Plus className="size-4" /> {active.createLabel}
            </PrimaryButton>
          ) : undefined
        }
      />
      <TabBar
        idPrefix="master-data"
        label="Các danh mục hàng hóa"
        value={activeTab}
        items={tabs.map((tab) => ({ value: tab.id, label: tab.label }))}
        onValueChange={setSelectedTab}
      />
      {!activeTab && (
        <Card role="status" as="p" className="p-4 text-sm text-[#647068]">
          Bạn chưa có quyền truy cập danh mục dùng chung.
        </Card>
      )}
      <div
        role="tabpanel"
        id={`master-data-panel-${activeTab}`}
        aria-labelledby={`master-data-tab-${activeTab}`}
      >
        {activeTab === MASTER_DATA_TAB.CATEGORY && (
          <CatalogManagementSection kind={MASTER_DATA_TAB.CATEGORY} state={categoryCatalog} />
        )}
        {activeTab === MASTER_DATA_TAB.UOM && (
          <CatalogManagementSection kind={MASTER_DATA_TAB.UOM} state={uomCatalog} />
        )}
        {activeTab === MASTER_DATA_TAB.SKU && (
          <>
            {can(PERMISSION.SKU.READ) && (
              <LookupTools
                skus={skus}
                uoms={uoms}
                loading={loading || catalogLoading || Boolean(readError)}
              />
            )}
            {catalogError && <WorkflowFeedback error={catalogError} onRetry={() => void load()} />}
            {!can(PERMISSION.SKU.READ) && (
              <Card as="p" className="mb-4 px-4 py-3 text-sm text-[#647068]">
                Bạn chưa có quyền xem danh sách SKU.
              </Card>
            )}
            {can(PERMISSION.SKU.READ) && (
              <FilterBar
                query={query}
                onQueryChange={setQuery}
                placeholder="Tìm mã SKU hoặc tên nông sản…"
                resultCount={visibleSkus.length}
                selects={
                  can(PERMISSION.CATEGORY.READ)
                    ? [
                        {
                          label: 'Danh mục',
                          options: categoryOptions,
                          value: categoryId,
                          onChange: setCategoryId,
                        },
                      ]
                    : []
                }
              />
            )}
            {error && <WorkflowFeedback error={error} onRetry={() => void load()} />}
            {can(PERMISSION.SKU.READ) && !readError && (
              <SkuTable
                items={visibleSkus}
                loading={loading}
                canUpdate={can(PERMISSION.SKU.UPDATE)}
                onEdit={(sku) => setSkuDialog({ open: true, sku })}
                onRefresh={() => void load()}
                empty={
                  <MasterDataEmptyState
                    noun="SKU nào"
                    filtered={Boolean(query.trim()) || categoryId !== FILTER_LABEL.ALL_CATEGORIES}
                    onClear={() => {
                      setQuery('');
                      setCategoryId(FILTER_LABEL.ALL_CATEGORIES);
                    }}
                  />
                }
              />
            )}
            <Button
              variant="link"
              onClick={() => setBarcodeDialog(true)}
              disabled={!can(PERMISSION.BARCODE.CREATE)}
              title={!can(PERMISSION.BARCODE.CREATE) ? 'Bạn chưa có quyền tạo mã vạch' : undefined}
              className="mt-4"
            >
              <Barcode className="size-4" /> Thêm mã vạch
            </Button>
            <SkuDialog
              open={skuDialog.open}
              sku={skuDialog.sku}
              categories={categories}
              uoms={uoms}
              onOpenChange={(open) => setSkuDialog((current) => ({ ...current, open }))}
              onSaved={() => void load()}
            />
            <BarcodeDialog
              open={barcodeDialog}
              onOpenChange={setBarcodeDialog}
              onSaved={() => void load()}
            />
          </>
        )}
      </div>
    </>
  );
}
