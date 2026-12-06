'use client';

import { Popover } from 'radix-ui';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button, IconButton } from './button';
import { Card } from './card';
import { Input } from './input';
import { useFutureDatePicker } from '@/hooks/use-future-date-picker';
import type { DatePickerOptions } from '@/lib/date-picker';

export function FutureDatePicker(props: DatePickerOptions) {
  const f = useFutureDatePicker(props);
  return (
    <Popover.Root open={f.open} onOpenChange={f.setOpen}>
      <Popover.Trigger asChild>
        <IconButton
          aria-label="Chọn ngày từ hiện tại"
          disabled={props.disabled}
          className="absolute right-1 top-1/2 -translate-y-1/2"
        >
          <CalendarDays aria-hidden="true" className="size-4" />
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          asChild
          align="end"
          sideOffset={8}
          collisionPadding={16}
          onClick={(event) => event.stopPropagation()}
        >
          <Card
            shadow="default"
            aria-label="Chọn ngày từ hiện tại"
            className="z-[60] w-72 max-w-[calc(100vw-2rem)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-3"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <IconButton
                aria-label="Tháng trước"
                disabled={f.previousDisabled}
                onClick={() => f.changeMonth(-1)}
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </IconButton>
              <strong aria-live="polite" className="text-sm">
                Tháng {f.monthNumber} / {f.year}
              </strong>
              <IconButton
                disabled={f.nextDisabled}
                aria-label="Tháng sau"
                onClick={() => f.changeMonth(1)}
              >
                <ChevronRight aria-hidden="true" className="size-4" />
              </IconButton>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((day) => (
                <span key={day} className="py-1 text-[#77827B]">
                  {day}
                </span>
              ))}
              {Array.from({ length: f.offset }, (_, i) => (
                <span key={`blank-${i}`} aria-hidden="true" />
              ))}
              {f.days.map((day) =>
                day.visible ? (
                  <Button
                    key={day.date}
                    variant={day.selected ? 'primary' : 'ghost'}
                    aria-label={`Chọn ngày ${day.date}`}
                    aria-pressed={day.selected}
                    className="min-h-8 rounded-md px-0 py-1 text-xs"
                    onClick={() => f.choose(day.date)}
                  >
                    {day.label}
                  </Button>
                ) : (
                  <span key={day.date} aria-hidden="true" />
                )
              )}
            </div>
            <p className="mt-3 text-xs text-[#77827B]">Chỉ hiển thị ngày trong khoảng cho phép.</p>
            {props.type === 'datetime-local' && (
              <label className="mt-3 block text-sm">
                Giờ dự kiến
                <Input
                  type="time"
                  className="mt-1"
                  value={f.timeValue}
                  disabled={!f.dateValue}
                  min={f.timeMinimum}
                  max={f.timeMaximum}
                  onChange={(event) => f.changeTime(event.target.value)}
                />
              </label>
            )}
            <div className="mt-3 flex justify-between gap-2">
              <Button variant="link" disabled={f.todayDisabled} onClick={f.chooseToday}>
                Ngày sớm nhất
              </Button>
              <Popover.Close asChild>
                <Button variant="outline">Xong</Button>
              </Popover.Close>
            </div>
          </Card>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
