import React from 'react';

export const ProductSkeleton: React.FC = () => {
  return (
    <div
      className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden"
      aria-hidden="true"
    >
      <div className="h-36 sm:h-48 w-full bg-stone-100 dark:bg-zinc-800/80" />
      <div className="px-2.5 sm:px-3.5 pt-2.5 pb-2 space-y-2">
        <div className="h-4 w-4/5 rounded bg-stone-200/80 dark:bg-zinc-800" />
        <div className="h-3.5 w-3/5 rounded bg-stone-200/70 dark:bg-zinc-800" />
        <div className="flex justify-between pt-1">
          <div className="h-5 w-24 rounded bg-stone-200/80 dark:bg-zinc-800" />
          <div className="h-3.5 w-16 rounded bg-stone-200/70 dark:bg-zinc-800" />
        </div>
      </div>
      <div className="border-t border-zinc-100 dark:border-zinc-800 px-2.5 sm:px-3.5 py-2 space-y-2.5">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 sm:w-5 sm:h-5 rounded bg-stone-200/80 dark:bg-zinc-800" />
              <div className="h-3 w-16 rounded bg-stone-200/80 dark:bg-zinc-800" />
            </div>
            <div className="h-3.5 w-14 rounded bg-stone-200/80 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
      <div className="p-2.5 sm:p-3 border-t border-zinc-100 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/40">
        <div className="h-9 sm:h-10 w-full rounded-lg bg-stone-200/80 dark:bg-zinc-800" />
      </div>
    </div>
  );
};
