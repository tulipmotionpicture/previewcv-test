"use client";

import { useEffect, useMemo, useState } from "react";

/** One page of a list held in the browser; goes back to page 1 when `resetKey` changes (filters). */
export function usePaged<T>(items: T[] | null | undefined, size: number, resetKey: unknown = null) {
  const [page, setPage] = useState(1);
  const total = items?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / size));
  useEffect(() => setPage(1), [resetKey]);
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const pageItems = useMemo(() => (items ? items.slice((page - 1) * size, page * size) : []), [items, page, size]);
  return { page, setPage, pages, total, size, pageItems };
}

/** "26-50 of 312" with Previous / Next. Renders nothing when everything fits on one page. */
export default function Pager({
  page,
  pages,
  total,
  size,
  onPage,
  noun = "item",
  className = "",
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  onPage: (p: number) => void;
  noun?: string;
  className?: string;
}) {
  if (pages <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  const btn = "rounded-md border border-gray-200 px-3 py-1 disabled:opacity-40 dark:border-gray-600";
  return (
    <div className={`flex items-center justify-between gap-2 text-sm ${className}`}>
      <span className="text-gray-500">
        {from}-{to} of {total} {noun}
        {total === 1 ? "" : "s"}
      </span>
      <div className="flex items-center gap-2">
        <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <span className="py-1 text-gray-500">
          {page} / {pages}
        </span>
        <button className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
