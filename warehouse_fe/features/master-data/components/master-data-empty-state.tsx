import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/empty-state';

export function MasterDataEmptyState({
  noun,
  filtered,
  onClear,
}: {
  noun: string;
  filtered: boolean;
  onClear: () => void;
}) {
  return (
    <EmptyState
      title={filtered ? 'Không tìm thấy dữ liệu phù hợp với bộ lọc hiện tại.' : `Chưa có ${noun}.`}
      action={
        filtered ? (
          <Button variant="outline" onClick={onClear}>
            Xóa bộ lọc
          </Button>
        ) : undefined
      }
    />
  );
}
