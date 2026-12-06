'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';
import { Card } from '@/components/ui/card';

import { FormDialogContent } from '@/components/ui/form-dialog';

import { MASTER_DATA_TAB, UOM_TYPE } from '@/constants';

import { IconButton, Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Textarea } from '@/components/ui/textarea';
import { FilterBar } from '@/components/common/filter-bar';
import type {
  CatalogItem,
  CatalogKind,
  useCatalogManagement,
} from '@/features/master-data/hooks/use-catalog-management';
import type { Category, Uom } from '@/features/master-data/types/master-data.types';
import { Pencil, Trash2 } from 'lucide-react';
import { MasterDataEmptyState } from './master-data-empty-state';

export function CatalogManagementSection({
  kind,
  state,
}: {
  kind: CatalogKind;
  state: ReturnType<typeof useCatalogManagement>;
}) {
  const noun = kind === MASTER_DATA_TAB.CATEGORY ? 'phân loại nông sản' : 'đơn vị tính';
  const editPermission = state.can(state.permissions.UPDATE);
  const deletePermission = state.can(state.permissions.DELETE);
  const actions = (item: CatalogItem) => (
    <div className="flex items-center gap-1">
      <IconButton
        tone="neutral"
        type="button"
        aria-label={`Sửa ${item.name}`}
        title={!editPermission ? 'Bạn chưa có quyền sửa' : undefined}
        disabled={!editPermission}
        onClick={() => state.openEdit(item)}
      >
        <Pencil className="size-4" />
      </IconButton>
      <IconButton
        tone="danger"
        type="button"
        aria-label={`Vô hiệu hoá ${item.name}`}
        title={!deletePermission ? 'Bạn chưa có quyền vô hiệu hoá' : undefined}
        disabled={!deletePermission}
        onClick={() => state.setDeleting(item)}
      >
        <Trash2 className="size-4" />
      </IconButton>
    </div>
  );

  return (
    <>
      {state.can(state.permissions.READ) && (
        <FilterBar
          query={state.query}
          onQueryChange={state.setQuery}
          placeholder={`Tìm mã hoặc tên ${noun}…`}
          resultCount={state.filtered.length}
        />
      )}
      {state.error && (
        <WorkflowFeedback
          error={state.error}
          onRetry={state.readError ? () => void state.load() : undefined}
        />
      )}
      {!state.can(state.permissions.READ) && (
        <Card role="status" as="p" className="mb-4 p-4 text-sm text-[#647068]">
          Bạn chưa có quyền xem danh sách {noun}.
        </Card>
      )}
      {state.can(state.permissions.READ) && !state.readError && (
        <DataTable
          items={state.visible}
          getKey={(item) => item.id}
          loading={state.loading}
          empty={
            <MasterDataEmptyState
              noun={noun}
              filtered={Boolean(state.query.trim())}
              onClear={() => state.setQuery('')}
            />
          }
          pagination={{
            total: state.filtered.length,
            page: state.page,
            pageSize: state.pageSize,
            onPageChange: state.setPage,
            onPageSizeChange: state.setPageSize,
          }}
          title={`Danh sách ${noun}`}
          onRefresh={() => void state.load()}
          columns={[
            {
              id: 'code',
              header: 'Mã',
              render: (item) => item.code,
              className: 'font-mono font-semibold',
            },
            { id: 'name', header: 'Tên', render: (item) => item.name },
            {
              id: 'detail',
              header: kind === MASTER_DATA_TAB.CATEGORY ? 'Mô tả' : 'Loại / Số lẻ',
              render: (item) =>
                kind === MASTER_DATA_TAB.CATEGORY
                  ? ((item as Category).description ?? '—')
                  : `${(item as Uom).uomType} · ${(item as Uom).decimalScale}`,
            },
            { id: 'action', header: 'Thao tác', render: actions, truncate: false },
          ]}
          renderMobile={(item) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#21744F]">{item.code}</p>
                <p className="truncate font-semibold">{item.name}</p>
                <p className="truncate text-xs text-[#77827B]">
                  {kind === MASTER_DATA_TAB.CATEGORY
                    ? (item as Category).description
                    : (item as Uom).uomType}
                </p>
              </div>
              {actions(item)}
            </div>
          )}
        />
      )}
      <Dialog open={state.formOpen} onOpenChange={state.setFormOpen}>
        <FormDialogContent
          header={
            <DialogHeader>
              <DialogTitle>
                {state.editing ? 'Sửa' : 'Thêm'} {noun}
              </DialogTitle>
              <DialogDescription>
                Mã không thay đổi sau khi tạo. Dữ liệu được lưu vào danh mục dùng chung.
              </DialogDescription>
            </DialogHeader>
          }
          footer={
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => state.setFormOpen(false)}>
                Hủy
              </Button>
              <PrimaryButton disabled={state.busy} onClick={() => void state.save()}>
                {state.busy ? 'Đang lưu…' : state.editing ? 'Lưu thay đổi' : 'Tạo'}
              </PrimaryButton>
            </DialogFooter>
          }
        >
          <div className="grid gap-3">
            {kind === MASTER_DATA_TAB.CATEGORY ? (
              <>
                <TextField
                  className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
                  label="Mã phân loại"
                  required={!state.editing}
                  value={state.categoryForm.code}
                  disabled={Boolean(state.editing)}
                  onValueChange={(code) =>
                    state.setCategoryForm((current) => ({ ...current, code }))
                  }
                />
                <TextField
                  label="Tên phân loại"
                  required
                  value={state.categoryForm.name}
                  onValueChange={(name) =>
                    state.setCategoryForm((current) => ({ ...current, name }))
                  }
                />
                <FormField className="text-sm font-medium text-[#354239]" label={<>Mô tả</>}>
                  <Textarea
                    value={state.categoryForm.description}
                    onChange={(event) =>
                      state.setCategoryForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    className="mt-1.5"
                  />
                </FormField>
              </>
            ) : (
              <>
                <TextField
                  className="disabled:bg-[#F3F5F4] disabled:text-[#879189]"
                  label="Mã đơn vị"
                  required={!state.editing}
                  value={state.uomForm.code}
                  disabled={Boolean(state.editing)}
                  onValueChange={(code) => state.setUomForm((current) => ({ ...current, code }))}
                />
                <TextField
                  label="Tên đơn vị"
                  required
                  value={state.uomForm.name}
                  onValueChange={(name) => state.setUomForm((current) => ({ ...current, name }))}
                />
                <SelectField
                  label="Loại đơn vị"
                  required
                  value={state.uomForm.uomType}
                  onValueChange={(uomType) =>
                    state.setUomForm((current) => ({ ...current, uomType }))
                  }
                  options={[UOM_TYPE.WEIGHT, UOM_TYPE.PACK, UOM_TYPE.VOLUME, UOM_TYPE.COUNT].map(
                    (value) => ({
                      value,
                      label: value,
                    })
                  )}
                />
                <TextField
                  min={0}
                  label="Số chữ số thập phân"
                  required
                  type="number"
                  value={String(state.uomForm.decimalScale)}
                  onValueChange={(decimalScale) =>
                    state.setUomForm((current) => ({
                      ...current,
                      decimalScale: Number(decimalScale),
                    }))
                  }
                />
              </>
            )}
          </div>
          {state.error && <WorkflowFeedback error={state.error} />}
        </FormDialogContent>
      </Dialog>
      <Dialog
        open={Boolean(state.deleting)}
        onOpenChange={(open) => {
          if (!open) state.setDeleting(null);
        }}
      >
        <FormDialogContent
          header={
            <DialogHeader>
              <DialogTitle>Vô hiệu hoá {noun}?</DialogTitle>
              <DialogDescription>
                {state.deleting?.name} sẽ không còn xuất hiện trong danh sách và bộ chọn. Dữ liệu
                liên quan vẫn được giữ.
              </DialogDescription>
            </DialogHeader>
          }
          footer={
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => state.setDeleting(null)}>
                Hủy
              </Button>
              <PrimaryButton disabled={state.busy} onClick={() => void state.deactivate()}>
                {state.busy ? 'Đang xử lý…' : 'Vô hiệu hoá'}
              </PrimaryButton>
            </DialogFooter>
          }
        >
          {state.error && <WorkflowFeedback error={state.error} />}
        </FormDialogContent>
      </Dialog>
    </>
  );
}
