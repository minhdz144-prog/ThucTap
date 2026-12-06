'use client';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import {
  DEFAULT_PAGINATION,
  LANGUAGE,
  PERMISSION,
  MASTER_DATA_TAB,
  UOM_TYPE,
  type CatalogKind,
} from '@/constants';

import { useMasterDataPermissions } from './use-master-data-permissions';
import { useScopedResource } from '@/hooks/use-scoped-resource';
import type { CategoryForm, UomForm } from '@/features/master-data/schemas/catalog-management';
import {
  categoryFormSchema,
  uomFormSchema,
} from '@/features/master-data/schemas/catalog-management';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import type { Category, Uom } from '@/features/master-data/types/master-data.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useCallback, useRef, useState } from 'react';

export type { CatalogKind } from '@/constants';
export type CatalogItem = Category | Uom;

export function useCatalogManagement(kind: CatalogKind, onChanged?: () => Promise<void>) {
  const { can, userId } = useMasterDataPermissions();
  const permissions = kind === MASTER_DATA_TAB.CATEGORY ? PERMISSION.CATEGORY : PERMISSION.UOM;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useToastError(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState<number>(DEFAULT_PAGINATION.PAGE);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGINATION.PAGE_SIZE);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<CatalogItem | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>({
    code: '',
    name: '',
    description: '',
  });
  const [uomForm, setUomForm] = useState<UomForm>({
    code: '',
    name: '',
    uomType: UOM_TYPE.WEIGHT,
    decimalScale: 4,
  });

  const fetchItems = useCallback(
    (): Promise<CatalogItem[]> =>
      kind === MASTER_DATA_TAB.CATEGORY
        ? masterDataService.getCategories()
        : masterDataService.getUoms(),
    [kind]
  );
  const resource = useScopedResource(`${userId}:global-${kind}`, can(permissions.READ), fetchItems);
  const items = resource.data ?? [];
  const loading = resource.loading;
  const load = async () => {
    setError(null);
    await resource.reload();
  };

  const openCreate = () => {
    if (!can(permissions.CREATE)) return;
    setEditing(null);
    setCategoryForm({ code: '', name: '', description: '' });
    setUomForm({ code: '', name: '', uomType: UOM_TYPE.WEIGHT, decimalScale: 4 });
    setError(null);
    setFormOpen(true);
  };

  const editRequest = useRef(0);
  const openEdit = async (item: CatalogItem) => {
    if (!can(permissions.UPDATE)) return;
    const request = ++editRequest.current;
    try {
      item =
        kind === MASTER_DATA_TAB.CATEGORY
          ? await masterDataService.getCategory(item.id)
          : await masterDataService.getUom(item.id);
      if (request !== editRequest.current) return;
      setEditing(item);
      if (kind === MASTER_DATA_TAB.CATEGORY) {
        const category = item as Category;
        setCategoryForm({
          code: category.code,
          name: category.name,
          description: category.description ?? '',
        });
      } else {
        const uom = item as Uom;
        setUomForm({
          code: uom.code,
          name: uom.name,
          uomType: uom.uomType,
          decimalScale: uom.decimalScale,
        });
      }
      setError(null);
      setFormOpen(true);
    } catch (e) {
      if (request === editRequest.current) setError(getWmsErrorMessage(e));
    }
  };

  const save = async () => {
    if (!can(editing ? permissions.UPDATE : permissions.CREATE) || busy) return;
    const parsed =
      kind === MASTER_DATA_TAB.CATEGORY
        ? categoryFormSchema.safeParse(categoryForm)
        : uomFormSchema.safeParse(uomForm);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (kind === MASTER_DATA_TAB.CATEGORY) {
        const value = categoryFormSchema.parse(categoryForm);
        if (editing)
          await masterDataService.updateCategory(editing.id, {
            name: value.name,
            description: value.description,
          });
        else await masterDataService.createCategory(value);
      } else {
        const value = uomFormSchema.parse(uomForm);
        if (editing)
          await masterDataService.updateUom(editing.id, {
            name: value.name,
            uomType: value.uomType,
            decimalScale: value.decimalScale,
          });
        else await masterDataService.createUom(value);
      }
      showToastMessage(
        'success',
        kind === MASTER_DATA_TAB.CATEGORY
          ? editing
            ? 'Đã cập nhật danh mục.'
            : 'Đã tạo danh mục.'
          : editing
            ? 'Đã cập nhật đơn vị tính.'
            : 'Đã tạo đơn vị tính.'
      );
      setFormOpen(false);
      await Promise.all([load(), onChanged?.()]);
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const deactivate = async () => {
    if (!deleting || !can(permissions.DELETE) || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === MASTER_DATA_TAB.CATEGORY)
        await masterDataService.deactivateCategory(deleting.id);
      else await masterDataService.deactivateUom(deleting.id);
      showToastMessage(
        'success',
        kind === MASTER_DATA_TAB.CATEGORY
          ? 'Đã vô hiệu hóa danh mục.'
          : 'Đã vô hiệu hóa đơn vị tính.'
      );
      setDeleting(null);
      setPage(DEFAULT_PAGINATION.PAGE);
      await Promise.all([load(), onChanged?.()]);
    } catch (requestError) {
      setError(getWmsErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const filtered = items.filter((item) =>
    `${item.code} ${item.name}`
      .toLocaleLowerCase(LANGUAGE.VI)
      .includes(query.trim().toLocaleLowerCase(LANGUAGE.VI))
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return {
    can,
    permissions,
    items,
    visible,
    filtered,
    loading,
    busy,
    error: error ?? resource.error ?? null,
    readError: resource.error,
    query,
    page: currentPage,
    pageSize,
    editing,
    formOpen,
    deleting,
    categoryForm,
    uomForm,
    setQuery: (value: string) => {
      setQuery(value);
      setPage(DEFAULT_PAGINATION.PAGE);
    },
    setPage,
    setPageSize: (value: number) => {
      setPageSize(value);
      setPage(DEFAULT_PAGINATION.PAGE);
    },
    setFormOpen,
    setDeleting,
    setCategoryForm,
    setUomForm,
    openCreate,
    openEdit,
    save,
    deactivate,
    load,
  };
}
