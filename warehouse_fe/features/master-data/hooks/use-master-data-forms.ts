'use client';
import { skuFormSteps } from '../schemas/sku-form-steps';

import { useToastError } from '@/hooks/use-toast-error';
import { showToastMessage } from '@/lib/toast-message';
import { PERMISSION, EMPTY_BARCODE, EMPTY_SKU } from '@/constants';

import { useMasterDataPermissions } from './use-master-data-permissions';
import type { BarcodeForm, SkuForm } from '@/features/master-data/schemas/master-data';
import {
  barcodeSchema,
  getBarcodeFormatError,
  skuSchema,
} from '@/features/master-data/schemas/master-data';
import { masterDataService } from '@/features/master-data/services/master-data.service';
import { skuImageService } from '@/features/master-data/services/sku-image.service';
import type {
  BarcodeTarget,
  Sku,
  SkuPayload,
} from '@/features/master-data/types/master-data.types';
import { getWmsErrorMessage } from '@/lib/api-error';
import { useEffect, useRef, useState } from 'react';
import {
  useFieldArray,
  useForm,
  useWatch,
  type FieldPath,
  type FieldPathValue,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';

export function useSkuDialogForm({
  open,
  sku,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  sku?: Sku;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useMasterDataPermissions();
  type SkuInput = z.input<typeof skuSchema>;
  const methods = useForm<SkuInput, unknown, SkuForm>({
    defaultValues: EMPTY_SKU,
    resolver: zodResolver(skuSchema),
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  });
  const { control, reset, setValue, getValues, handleSubmit, setError, getFieldState } = methods;
  useWatch({ control });
  const values = getValues();
  const form: SkuForm = {
    ...EMPTY_SKU,
    ...values,
    units: values.units ?? [],
    weightPerBaseUnit: values.weightPerBaseUnit ?? '',
    volumePerBaseUnit: values.volumePerBaseUnit ?? '',
  };
  const unitArray = useFieldArray({ control, name: 'units' });
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const pending = useRef(false);
  const uploadController = useRef<AbortController | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!open) return;
      setMessage(null);
      setImageError(null);
      reset(
        sku
          ? {
              skuCode: sku.skuCode,
              name: sku.name,
              imageUrl: sku.imageUrl ?? '',
              categoryId: sku.categoryId?.toString() ?? '',
              uomId: sku.units?.find((unit) => unit.isBase)?.uomId.toString() ?? '',
              units: (sku.units ?? [])
                .filter((unit) => !unit.isBase && unit.conversionType === 'FIXED')
                .map((unit) => ({
                  uomId: String(unit.uomId),
                  factorToBase: String(unit.factorToBase ?? ''),
                  isActive: unit.isActive,
                })),
              status: sku.status,
              shelfLife: sku.defaultShelfLifeDays?.toString() ?? '',
              weightPerBaseUnit: sku.weightPerBaseUnit?.toString() ?? '',
              volumePerBaseUnit: sku.volumePerBaseUnit?.toString() ?? '',
              isLotTracked: sku.isLotTracked,
              isExpiryTracked: sku.isExpiryTracked,
            }
          : EMPTY_SKU
      );
    }, 0);
    return () => {
      window.clearTimeout(timer);
      uploadController.current?.abort();
    };
  }, [open, setMessage, sku, reset]);
  const update = <Key extends keyof SkuForm>(key: Key, value: SkuForm[Key]) =>
    setValue(key, value as FieldPathValue<SkuInput, Key>, {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: methods.formState.isSubmitted,
    });
  const uploadImage = async (file: File) => {
    if (pending.current || !can(sku ? PERMISSION.SKU.UPDATE : PERMISSION.SKU.CREATE)) return;
    pending.current = true;
    const controller = new AbortController();
    uploadController.current = controller;
    setUploading(true);
    setImageError(null);
    try {
      const imageUrl = await skuImageService.upload(file, controller.signal);
      if (!controller.signal.aborted) update('imageUrl', imageUrl);
    } catch (error) {
      if (!controller.signal.aborted) setImageError(getWmsErrorMessage(error));
    } finally {
      pending.current = false;
      setUploading(false);
    }
  };
  const persist = async (value: SkuForm) => {
    const payload: Omit<SkuPayload, 'skuCode' | 'uomId'> = {
      name: value.name,
      weightPerBaseUnit: value.weightPerBaseUnit ? Number(value.weightPerBaseUnit) : null,
      volumePerBaseUnit: value.volumePerBaseUnit ? Number(value.volumePerBaseUnit) : null,
      imageUrl: value.imageUrl || null,
      status: value.status,
      isLotTracked: value.isLotTracked,
      isExpiryTracked: value.isExpiryTracked,
      units: value.units.map((unit) => ({
        uomId: Number(unit.uomId),
        factorToBase: Number(unit.factorToBase),
        isActive: unit.isActive,
      })),
      ...(value.categoryId ? { categoryId: Number(value.categoryId) } : {}),
      ...(value.shelfLife ? { defaultShelfLifeDays: Number(value.shelfLife) } : {}),
    };
    try {
      if (sku) {
        await masterDataService.updateSku(sku.id, payload);
      } else
        await masterDataService.createSku({
          ...payload,
          skuCode: value.skuCode,
          uomId: Number(value.uomId),
        });
      showToastMessage('success', sku ? 'Đã cập nhật SKU.' : 'Đã tạo SKU.');
      onOpenChange(false);
      onSaved();
    } catch (requestError) {
      setMessage(getWmsErrorMessage(requestError));
    }
  };
  const submit = async () => {
    if (pending.current || !can(sku ? PERMISSION.SKU.UPDATE : PERMISSION.SKU.CREATE)) return;
    pending.current = true;
    setSubmitting(true);
    setMessage(null);
    try {
      if (!sku && !getValues('uomId')) {
        setError('uomId', { type: 'required', message: 'Chọn đơn vị tính cơ sở.' });
        return;
      }
      await handleSubmit(persist, () => setMessage('Kiểm tra các trường được đánh dấu.'))();
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };
  const fieldError = (name: FieldPath<SkuInput>) =>
    getFieldState(name, methods.formState).error?.message;
  const updateUnit = (index: number, patch: Partial<SkuForm['units'][number]>) => {
    if (patch.uomId !== undefined)
      setValue(`units.${index}.uomId`, patch.uomId, {
        shouldDirty: true,
        shouldValidate: methods.formState.isSubmitted,
      });
    if (patch.factorToBase !== undefined)
      setValue(`units.${index}.factorToBase`, patch.factorToBase, {
        shouldDirty: true,
        shouldValidate: methods.formState.isSubmitted,
      });
    if (patch.isActive !== undefined)
      setValue(`units.${index}.isActive`, patch.isActive, {
        shouldDirty: true,
        shouldValidate: methods.formState.isSubmitted,
      });
  };
  return {
    can,
    form,
    update,
    message,
    submitting,
    submit,
    uploading,
    imageError,
    uploadImage,
    fieldError,
    unitKeys: unitArray.fields.map((field) => field.id),
    addUnit: () => unitArray.append({ uomId: '', factorToBase: '', isActive: true }),
    removeUnit: unitArray.remove,
    updateUnit,
    unitError:
      methods.formState.errors.units?.root?.message ?? methods.formState.errors.units?.message,
    isDirty: methods.formState.isDirty,
    steps: skuFormSteps(
      form,
      Boolean(sku),
      methods.formState.errors.units?.root?.message ?? methods.formState.errors.units?.message
    ),
  };
}

export function useBarcodeDialogForm({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { can } = useMasterDataPermissions();
  const [form, setForm] = useState<BarcodeForm>(EMPTY_BARCODE);
  const [targets, setTargets] = useState<BarcodeTarget[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);
  const [message, setMessage] = useToastError(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (!open) return;
      setForm(EMPTY_BARCODE);
      setMessage(null);
      setTargets([]);
      setTargetError(null);
      if (!can(PERMISSION.BARCODE.CREATE)) return;
      setLoadingTargets(true);
      void masterDataService
        .getBarcodeTargets()
        .then((items) => {
          if (active) setTargets(items);
        })
        .catch((error: unknown) => {
          if (active) setTargetError(getWmsErrorMessage(error));
        })
        .finally(() => {
          if (active) setLoadingTargets(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, can, setMessage]);
  const submit = async () => {
    if (!can(PERMISSION.BARCODE.CREATE) || submitting || loadingTargets) return;
    const parsed = barcodeSchema.safeParse(form);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ.');
      return;
    }
    const sku = targets.find((item) => item.skuId === Number(parsed.data.skuId));
    const unit = sku?.units.find((item) => item.uomId === Number(parsed.data.uomId));
    if (!unit) {
      setMessage('SKU hoặc đơn vị tính không còn hợp lệ. Hãy chọn lại.');
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      await masterDataService.createBarcode({
        skuUomId: unit.skuUomId,
        barcode: parsed.data.barcode,
        barcodeType: parsed.data.barcodeType,
        isPrimary: parsed.data.isPrimary,
      });
      showToastMessage('success', 'Đã tạo mã vạch.');
      onOpenChange(false);
      onSaved();
    } catch (requestError) {
      setMessage(getWmsErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  };
  const selectedSku = targets.find((item) => item.skuId === Number(form.skuId));
  const formatError = form.barcode ? getBarcodeFormatError(form.barcode, form.barcodeType) : null;
  return {
    can,
    form,
    setForm,
    message,
    submitting,
    submit,
    targets,
    selectedSku,
    loadingTargets,
    targetError,
    formatError,
  };
}
