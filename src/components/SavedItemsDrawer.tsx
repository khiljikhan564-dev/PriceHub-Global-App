import React from 'react';
import { ShoppingBag, Star, Trash2, X } from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import type { ProductResult } from '../types';

interface SavedItemsDrawerProps {
  open: boolean;
  onClose: () => void;
  savedItems: ProductResult[];
  onRemoveItem: (product: ProductResult) => void;
  onOrderItem: (product: ProductResult) => void;
  t: TranslationStrings;
}

export const SavedItemsDrawer: React.FC<SavedItemsDrawerProps> = ({
  open,
  onClose,
  savedItems,
  onRemoveItem,
  onOrderItem,
  t,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.savedItemsLabel}
        className="relative z-10 w-full max-w-md h-full bg-white dark:bg-zinc-950 border-s border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
            <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {t.savedItemsLabel} ({savedItems.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved items"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {savedItems.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-8 text-center my-6">
              <Star className="w-9 h-9 text-zinc-400 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {t.noSavedTitle}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t.noSavedBody}
              </p>
            </div>
          ) : (
            savedItems.map((product) => (
              <div
                key={product.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 flex gap-3"
              >
                <div className="w-16 h-16 rounded-lg bg-white border border-zinc-200 dark:border-zinc-800 p-1.5 shrink-0 flex items-center justify-center">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <ShoppingBag className="w-6 h-6 text-zinc-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {product.title}
                  </h3>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400">
                      {product.formattedBestPrice}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {product.bestStore}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOrderItem(product);
                      }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {t.orderNow}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(product)}
                      aria-label={t.removeLabel}
                      title={t.removeLabel}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
};
