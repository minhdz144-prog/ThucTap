'use client';

import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { SUPPLIERS_TAB, PERMISSION, RECORD_STATUS } from '@/constants';

import { TabBar } from '@/components/ui/tab-bar';
import { PageHeading } from '@/components/common/page-header';
import { Card } from '@/components/ui/card';
import { PrimaryButton } from '@/components/ui/primary-button';
import { FilterBar } from '@/components/common/filter-bar';
import { StatCards } from '@/components/common/stat-card';
import { LinkSkuDialog } from '@/features/suppliers/components/link-sku-dialog';
import { PriceFormDialog } from '@/features/suppliers/components/price-form-dialog';
import { PriceList } from '@/features/suppliers/components/price-list';
import { SupplierDetailDialog } from '@/features/suppliers/components/supplier-detail-dialog';
import { SupplierFormDialog } from '@/features/suppliers/components/supplier-form-dialog';
import { SupplierTable } from '@/features/suppliers/components/supplier-table';
import { useSuppliersPage } from '@/features/suppliers/hooks/use-suppliers-page';
import { Plus } from 'lucide-react';

export function SuppliersPage() {
  const {
    can,
    t,
    tab,
    setTab,
    suppliers,
    skus,
    query,
    setQuery,
    loading,
    error,
    createOpen,
    setCreateOpen,
    editingSupplier,
    setEditingSupplier,
    detail,
    setDetail,
    detailLoading,
    linkSupplier,
    setLinkSupplier,
    priceDialogOpen,
    setPriceDialogOpen,
    editingPrice,
    setEditingPrice,
    load,
    handleDetail,
    activeCount,
    withContactCount,
    filteredPrices,
    deactivateSupplier,
    deactivatePrice,
  } = useSuppliersPage();
  return (
    <>
      <PageHeading
        eyebrow="Danh mục"
        title="Nhà cung cấp & bảng giá nhập"
        description="Quản lý hồ sơ nhà cung cấp và liên kết nguồn cung cho từng SKU."
        action={
          tab === SUPPLIERS_TAB.SUPPLIERS ? (
            <PrimaryButton
              className="w-full sm:w-auto"
              disabled={!can(PERMISSION.SUPPLIER.CREATE)}
              title={
                !can(PERMISSION.SUPPLIER.CREATE) ? 'Bạn chưa có quyền tạo nhà cung cấp' : undefined
              }
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="size-4" /> Thêm nhà cung cấp
            </PrimaryButton>
          ) : (
            <PrimaryButton
              className="w-full sm:w-auto"
              disabled={!can(PERMISSION.SUPPLIER.CREATE)}
              title={
                !can(PERMISSION.SUPPLIER.CREATE) ? 'Bạn chưa có quyền thêm giá nhập' : undefined
              }
              onClick={() => setPriceDialogOpen(true)}
            >
              <Plus className="size-4" /> {t('Thêm giá nhập')}
            </PrimaryButton>
          )
        }
      />
      <TabBar
        idPrefix="suppliers"
        label={t('Nhà cung cấp & bảng giá')}
        value={tab}
        items={[
          { value: SUPPLIERS_TAB.SUPPLIERS, label: t('Nhà cung cấp') },
          { value: SUPPLIERS_TAB.PRICES, label: t('Bảng giá nhập') },
        ]}
        onValueChange={(value) => {
          setTab(value);
          setQuery('');
        }}
      />
      {!can(PERMISSION.SUPPLIER.READ) && (
        <Card as="p" className="mb-4 px-4 py-3 text-sm text-[#647068]">
          Bạn chưa có quyền xem danh sách nhà cung cấp và bảng giá.
        </Card>
      )}
      <div role="tabpanel" id={`suppliers-panel-${tab}`} aria-labelledby={`suppliers-tab-${tab}`}>
        {tab === SUPPLIERS_TAB.SUPPLIERS ? (
          <>
            <StatCards
              items={[
                { label: 'Tổng nhà cung cấp', value: String(suppliers.length) },
                { label: 'Đang hoạt động', value: String(activeCount), tone: 'green' },
                { label: 'Có thông tin liên hệ', value: String(withContactCount), tone: 'blue' },
              ]}
            />
            <FilterBar
              query={query}
              onQueryChange={setQuery}
              placeholder="Tìm mã, tên hoặc mã số thuế…"
              resultCount={suppliers.length}
            />
            {error && <WorkflowFeedback error={error} />}
            <SupplierTable
              items={suppliers}
              loading={loading}
              canCreate={can(PERMISSION.SUPPLIER.CREATE)}
              canUpdate={can(PERMISSION.SUPPLIER.UPDATE)}
              onDetail={(supplier) => void handleDetail(supplier)}
              onLink={setLinkSupplier}
              onEdit={setEditingSupplier}
              onDeactivate={(supplier) => void deactivateSupplier(supplier)}
            />
          </>
        ) : (
          <PriceList
            items={filteredPrices}
            loading={loading}
            query={query}
            onQueryChange={setQuery}
            error={error}
            onEdit={setEditingPrice}
            onDeactivate={(price) => void deactivatePrice(price)}
            canUpdate={can(PERMISSION.SUPPLIER.UPDATE)}
          />
        )}
      </div>
      <SupplierFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSaved={() => void load()}
      />
      <SupplierFormDialog
        open={Boolean(editingSupplier)}
        supplier={editingSupplier}
        onOpenChange={(open) => {
          if (!open) setEditingSupplier(null);
        }}
        onSaved={() => void load()}
      />
      <SupplierDetailDialog
        supplier={detail}
        loading={detailLoading}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      />
      <LinkSkuDialog
        supplier={linkSupplier}
        skus={skus}
        onOpenChange={(open) => {
          if (!open) setLinkSupplier(null);
        }}
        onSaved={() => void load()}
      />
      <PriceFormDialog
        open={priceDialogOpen || Boolean(editingPrice)}
        price={editingPrice}
        suppliers={suppliers.filter((supplier) => supplier.status === RECORD_STATUS.ACTIVE)}
        skus={skus}
        onOpenChange={(open) => {
          setPriceDialogOpen(open);
          if (!open) setEditingPrice(null);
        }}
        onSaved={() => void load()}
      />
    </>
  );
}
