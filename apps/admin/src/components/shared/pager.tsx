import { adminPageSize } from '@nivo/types/display';
import { Button } from '@nivo/ui';
import { ChevronLeft, ChevronRight } from 'lucide-react';
export function Pager({
  page,
  total,
  setPage,
}: {
  page: number;
  total: number;
  setPage: (page: number) => void;
}) {
  if (page === 1 && total <= adminPageSize) return null;
  return (
    <div className="flex items-center justify-center gap-3 p-4">
      <Button
        className="ghost"
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={16} />
      </Button>
      Page {page}
      <Button
        className="ghost"
        aria-label="Next page"
        disabled={page * adminPageSize >= total}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={16} />
      </Button>
    </div>
  );
}
