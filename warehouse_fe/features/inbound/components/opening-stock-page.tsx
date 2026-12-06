'use client';
import { WorkflowFeedback } from '@/components/common/workflow-feedback';
import { FormField } from '@/components/ui/form-field';

import { buttonStyles } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table';
import { StatusBadge } from '@/components/common/status-badge';
import { PageHeading } from '@/components/common/page-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';

import { Card } from '@/components/ui/card';
import { SelectField } from '@/components/ui/fields';
import { Input } from '@/components/ui/input';
import { useOpeningStock } from '@/features/inbound/hooks/use-opening-stock';

export function OpeningStockPage() {
  const {
    warehouses,
    warehouseId,
    setWarehouseId,
    batchCode,
    setBatchCode,
    file,
    setFile,
    fileInput,
    preview,
    setPreview,
    busy,
    loading,
    error,
    setError,
    setSuccess,
    success,
    allowed,
    handlePreview,
    handleImport,
  } = useOpeningStock();

  return (
    <main>
      <PageHeading
        eyebrow="Tồn kho"
        title="Import tồn đầu kỳ"
        description="Tải file Excel, kiểm tra từng dòng rồi xác nhận cộng tồn vào kho."
      />
      {!allowed ? (
        <Card role="alert" as="p" className="p-5 text-sm">
          Bạn chưa có quyền điều chỉnh tồn kho.
        </Card>
      ) : (
        <div className="space-y-3">
          <Card as="section" shadow="default" className="p-4 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-[#26332B]">1. Chuẩn bị dữ liệu</h2>
                <p className="mt-1 text-sm text-[#77827B]">
                  File .xlsx cần có cột skuCode và quantity. Các cột còn lại: locationCode, lotNo,
                  manufacturedAt, expiryDate (ngày YYYY-MM-DD).
                </p>
              </div>
              <a
                href="/opening-stock-template.xlsx"
                download
                className={buttonStyles('outline', 'text-[#21744F]')}
              >
                <Download className="size-4" /> Tải file mẫu
              </a>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Kho nhập tồn"
                required
                value={warehouseId}
                placeholder="Chọn kho"
                disabled={loading || busy}
                onValueChange={(value) => {
                  setWarehouseId(value);
                  setPreview(null);
                  setSuccess(null);
                  setError(null);
                }}
                options={warehouses.map((warehouse) => ({
                  value: String(warehouse.id),
                  label: `${warehouse.code} · ${warehouse.name}`,
                }))}
              />
              <FormField
                className="block text-sm font-medium text-[#354239]"
                label={<>Mã đợt import</>}
              >
                <Input
                  value={batchCode}
                  disabled={busy}
                  maxLength={100}
                  onChange={(event) => setBatchCode(event.target.value)}
                  placeholder="VD: OPEN-WH01-20261005"
                  className="mt-1.5"
                />
              </FormField>
              <FormField
                className="block text-sm font-medium text-[#354239] sm:col-span-2"
                label={<>File Excel (.xlsx, tối đa 5 MB)</>}
              >
                <Input
                  ref={fileInput}
                  type="file"
                  accept=".xlsx"
                  disabled={busy}
                  onChange={(event) => {
                    setFile(event.target.files?.[0] ?? null);
                    setPreview(null);
                    setSuccess(null);
                    setError(null);
                  }}
                  className="mt-1.5"
                />
              </FormField>
            </div>
            <PrimaryButton
              className="mt-5"
              disabled={!file || !warehouseId || busy}
              onClick={() => void handlePreview()}
            >
              <FileSpreadsheet className="size-4" />{' '}
              {busy ? 'Đang xử lý…' : 'Xem trước và kiểm tra'}
            </PrimaryButton>
          </Card>
          {error && <WorkflowFeedback error={error} />}
          {success && <WorkflowFeedback success={success} />}
          {preview && (
            <Card as="section" shadow="default" className="p-4 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-[#26332B]">2. Kiểm tra và xác nhận</h2>
                  <p className="mt-1 text-sm text-[#77827B]">
                    {preview.totalRows} dòng · {preview.errorRows} dòng lỗi
                  </p>
                </div>
                <PrimaryButton
                  disabled={!preview.canImport || !batchCode.trim() || busy}
                  onClick={() => void handleImport()}
                >
                  <Upload className="size-4" /> {busy ? 'Đang nhập…' : 'Xác nhận nhập tồn'}
                </PrimaryButton>
              </div>
              {preview.errorRows > 0 && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg bg-[#FFF4E9] px-3 py-2 text-sm text-[#9A552F]"
                >
                  Hãy sửa file và tải lại sau khi xử lý toàn bộ dòng lỗi.
                </p>
              )}
              <div className="mt-4 max-h-[420px] overflow-auto">
                <DataTable
                  items={preview.rows}
                  getKey={(row) => row.rowNumber}
                  columns={[
                    { id: 'row', header: 'Dòng Excel', render: (row) => row.rowNumber },
                    { id: 'sku', header: 'Mặt hàng', render: (row) => row.skuCode },
                    {
                      id: 'location',
                      header: 'Vị trí',
                      render: (row) => row.locationCode || 'Mặc định',
                    },
                    { id: 'lot', header: 'Lô', render: (row) => row.lotNo || '—' },
                    { id: 'expiry', header: 'HSD', render: (row) => row.expiryDate || '—' },
                    { id: 'quantity', header: 'Số lượng', render: (row) => row.quantity },
                    {
                      id: 'result',
                      header: 'Kết quả',
                      truncate: false,
                      render: (row) =>
                        row.errors.length ? (
                          <p className="max-w-sm whitespace-normal text-[#A33A2B]">
                            {row.errors.join('; ')}
                          </p>
                        ) : (
                          <StatusBadge status="Hợp lệ" tone="success" />
                        ),
                    },
                  ]}
                  renderMobile={(row) => (
                    <div className="space-y-2 text-sm">
                      <strong>
                        Dòng {row.rowNumber} · {row.skuCode || 'Thiếu SKU'}
                      </strong>
                      <p>
                        {row.quantity} · {row.locationCode || 'Mặc định'}
                      </p>
                      <p>
                        Lô {row.lotNo || '—'} · HSD {row.expiryDate || '—'}
                      </p>
                      {row.errors.length ? (
                        <p className="text-[#A33A2B]">{row.errors.join('; ')}</p>
                      ) : (
                        <StatusBadge status="Hợp lệ" tone="success" />
                      )}
                    </div>
                  )}
                />
              </div>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
