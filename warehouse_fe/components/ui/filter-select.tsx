'use client';

import { LANGUAGE } from '@/constants';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import {
  Apple,
  ArrowRightLeft,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Carrot,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleGauge,
  CircleX,
  ClipboardCheck,
  Clock3,
  CookingPot,
  FilePenLine,
  Gauge,
  Layers3,
  ListFilter,
  LockKeyhole,
  MapPin,
  Package,
  PackageMinus,
  PackagePlus,
  PackageSearch,
  ScanBarcode,
  Send,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Snowflake,
  Store,
  Tag,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Truck,
  Warehouse,
  Weight,
  Wheat,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { createElement } from 'react';

function selectionIcon(label: string): LucideIcon {
  const normalized = label.toLocaleLowerCase(LANGUAGE.VI);
  if (normalized.includes('hạn')) return CalendarDays;
  if (normalized.includes('kênh')) return Store;
  if (normalized.includes('mức tồn') || normalized.includes('trạng thái')) return Gauge;
  if (normalized.includes('danh mục')) return Apple;
  if (normalized.includes('nhà cung cấp')) return Building2;
  if (normalized.includes('vai trò')) return ShieldCheck;
  if (normalized.includes('mã vạch')) return ScanBarcode;
  if (normalized.includes('đơn vị')) return Weight;
  if (normalized.includes('sku') || normalized.includes('sản phẩm')) return Package;
  if (normalized.includes('kho')) return Warehouse;
  if (
    normalized.includes('vị trí') ||
    normalized.includes('ô kệ') ||
    normalized.includes('staging')
  )
    return MapPin;
  if (normalized.includes('cấp')) return Layers3;
  if (normalized.includes('cách xử lý')) return TriangleAlert;
  if (normalized === 'loại') return ArrowRightLeft;
  if (normalized.includes('số dòng')) return ListFilter;
  return Tag;
}

function selectionOptionIcon(option: string, label: string): LucideIcon {
  if (option.startsWith('Tất cả')) return ListFilter;
  if (label.includes('Kênh')) {
    if (option === 'Siêu thị') return Store;
    if (option === 'B2B') return BriefcaseBusiness;
    if (option === 'Cửa hàng') return ShoppingBag;
    if (option === 'TMĐT') return Smartphone;
  }
  if (label.includes('Mức tồn')) {
    if (option === 'Hết hàng') return PackageMinus;
    if (option === 'Tồn thấp') return TrendingDown;
    if (option === 'Tồn cao') return TrendingUp;
    if (option === 'Bình thường') return Gauge;
  }
  if (label.includes('Danh mục')) {
    if (option.includes('Trái cây')) return Apple;
    if (option.includes('Rau củ')) return Carrot;
    if (option === 'Ngũ cốc') return Wheat;
    if (option.includes('chế biến')) return Package;
    if (option === 'Gia vị') return CookingPot;
  }
  if (label.includes('Loại kho')) {
    if (option.includes('mát')) return Snowflake;
    if (option === 'Kho thoáng') return Wind;
    if (option === 'Kho khô') return Warehouse;
    if (option.includes('Sơ chế')) return ClipboardCheck;
  }
  if (label === 'Loại') {
    if (option === 'Nhập kho') return PackagePlus;
    if (option === 'Xuất kho') return PackageMinus;
    if (option === 'Chuyển vị trí') return ArrowRightLeft;
    if (option === 'Điều chỉnh') return SlidersHorizontal;
  }
  if (option.includes('Bản nháp')) return FilePenLine;
  if (option.includes('Đang nhận')) return Truck;
  if (option.includes('Đang lấy')) return PackageSearch;
  if (option.includes('Đang đóng')) return Package;
  if (option.includes('Chờ xử lý')) return Clock3;
  if (option.includes('Chờ')) return CircleAlert;
  if (option.includes('Sắp hết hạn')) return TriangleAlert;
  if (
    option.includes('Hoàn thành') ||
    option.includes('Còn hạn') ||
    option.includes('Hoạt động') ||
    option.includes('Bình thường')
  )
    return CircleCheck;
  if (option.includes('Đã xuất kho')) return Send;
  if (option === 'Đầy') return CircleGauge;
  if (option.includes('Đã huỷ') || option.includes('Đã hủy') || option.includes('Đã hết hạn'))
    return CircleX;
  if (option.includes('Khoá') || option.includes('Khóa')) return LockKeyhole;
  return selectionIcon(label);
}

export interface FilterSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
  onOpenChange?: (open: boolean) => void;
  icon?: LucideIcon;
  getOptionIcon?: (label: string) => LucideIcon;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
  emptyLabel?: string;
  placeholder?: string;
  id?: string;
  name?: string;
  ariaDescribedBy?: string;
  invalid?: boolean;
  align?: 'start' | 'center' | 'end';
}

export function FilterSelect({
  label,
  value,
  options,
  onChange,
  onOpenChange,
  icon,
  getOptionIcon,
  disabled = false,
  compact = false,
  className,
  emptyLabel = 'Không có dữ liệu phù hợp',
  placeholder,
  id,
  name,
  ariaDescribedBy,
  invalid,
  align = 'start',
}: FilterSelectProps) {
  const { t } = useTranslation();
  const selectedOption = options.find((option) => option.value === value);
  const showingPlaceholder = !selectedOption && Boolean(placeholder);

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="plain"
          type="button"
          id={id}
          name={name}
          aria-label={t(label)}
          aria-describedby={ariaDescribedBy}
          data-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            'inline-flex h-11 min-w-[230px] sm:h-10 items-center gap-2 rounded-lg border border-[#DDE3DF] bg-white py-2 pl-3 pr-2.5 text-left text-sm text-[#425047] outline-none transition hover:border-[#B8C7BD] focus-visible:border-[#21744F] focus-visible:ring-2 focus-visible:ring-[#21744F]/10 disabled:cursor-not-allowed disabled:opacity-50',
            compact && 'min-w-[120px] px-2.5 text-xs',
            className
          )}
        >
          {!compact &&
            createElement(icon ?? selectionIcon(label), {
              'aria-hidden': true,
              className: 'size-4 shrink-0 text-[#879189]',
            })}
          <span className={cn('flex-1 truncate', showingPlaceholder && 'text-[#9AA49E]')}>
            {selectedOption ? t(selectedOption.label) : t(placeholder ?? label)}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-[#647068]" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="max-h-72 w-(--radix-dropdown-menu-trigger-width) overflow-y-auto rounded-lg border border-[#DDE3DF] bg-white p-1 shadow-lg"
      >
        {options.length === 0 && (
          <DropdownMenuItem disabled className="px-2.5 py-2 text-sm text-[#879189]">
            {t(emptyLabel)}
          </DropdownMenuItem>
        )}
        {options.map((option) => {
          const OptionIcon =
            getOptionIcon?.(option.label) ?? selectionOptionIcon(option.label, label);
          const selected = option.value === value;
          return (
            <DropdownMenuItem
              key={option.value}
              disabled={option.disabled}
              onSelect={() => onChange(option.value)}
              className={cn(
                'min-h-9 gap-2 rounded-md px-2.5 py-2 text-sm text-[#425047] focus:bg-[#E7F4ED] focus:text-[#21744F]',
                selected && 'bg-[#E7F4ED] font-medium text-[#21744F]'
              )}
            >
              {!compact && (
                <OptionIcon aria-hidden="true" className="size-4 shrink-0 text-[#7C8880]" />
              )}
              <span className="min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]">
                {t(option.label)}
              </span>
              {selected && <CircleCheck aria-hidden="true" className="size-4 text-[#21744F]" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
