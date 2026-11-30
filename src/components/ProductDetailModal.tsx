import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Truck,
  X,
} from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import type { ProductResult } from '../types';
import { sanitizeExternalHttpsUrl } from '../utils/security';

interface ProductDetailModalProps {
  product: ProductResult | null;
  isSaved: boolean;
  onClose: () => void;
  onToggleSave: (product: ProductResult) => void;
  onAddToCart: (
    product: ProductResult,
    storeIndex: number,
    quantity: number
  ) => void;
  onStartOrder: (
    product: ProductResult,
    storeIndex: number,
    quantity: number
  ) => void;
  t: TranslationStrings;
}

const BRIGHT_BADGE_COLORS = new Set(['#FEEE00', '#FACC15', '#FFE600']);

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isSaved,
  onClose,
  onToggleSave,
  onAddToCart,
  onStartOrder,
  t,
}) => {
  const [selectedStoreIndex, setSelectedStoreIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (product) {
      setSelectedStoreIndex(0);
      setQuantity(1);
      setJustAdded(false);
    }
  }, [product]);

  if (!product) return null;

  const activeOffer =
    product.offers[selectedStoreIndex] ?? product.offers[0] ?? null;

  const handleAddCart = () => {
    onAddToCart(product, selectedStoreIndex, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-4xl h-[94dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-2xl flex flex-col overflow-hidden">
        {/* Sticky Top Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-white dark:bg-zinc-950 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>Back</span>
          </button>

          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Buyer Protection · Verified Deal</span>
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Large Product Image Gallery */}
            <div className="md:col-span-5 relative rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white p-6 flex items-center justify-center min-h-[240px] sm:min-h-[300px]">
              <button
                type="button"
                onClick={() => onToggleSave(product)}
                aria-pressed={isSaved}
                aria-label={isSaved ? 'Remove from saved' : 'Save to Starred'}
                className={`absolute top-3 end-3 w-10 h-10 rounded-full border flex items-center justify-center transition-all cursor-pointer shadow-xs ${
                  isSaved
                    ? 'bg-amber-50 border-amber-300 text-amber-500'
                    : 'bg-white border-zinc-200 text-zinc-400 hover:text-amber-500'
                }`}
              >
                <Star
                  className={`w-5 h-5 ${
                    isSaved ? 'fill-amber-400 text-amber-500' : ''
                  }`}
                />
              </button>

              {product.imageUrl ? (
                <img
                  src={product.imageUrl}
                  alt={product.title}
                  referrerPolicy="no-referrer"
                  className="max-h-64 sm:max-h-72 max-w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center text-zinc-400 py-10">
                  <ShoppingBag className="w-12 h-12 mb-2" />
                  <span className="text-xs">{product.brand}</span>
                </div>
              )}
            </div>

            {/* Product Overview & Contiguous Purchase Controls */}
            <div className="md:col-span-7 space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                    {product.brand}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <strong className="text-zinc-800 dark:text-zinc-200">
                      {product.rating.toFixed(1)}
                    </strong>
                    {product.reviewCount > 0 && (
                      <span>({product.reviewCount.toLocaleString()})</span>
                    )}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Buyer Protection
                  </span>
                </div>

                <h1 className="font-display text-lg sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50 leading-snug">
                  {product.title}
                </h1>
              </div>

              {activeOffer && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Selected Store: <strong>{activeOffer.storeName}</strong>
                    </p>
                    <p className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {activeOffer.formattedPrice}
                    </p>
                  </div>

                  {/* Quantity Selector */}
                  <div className="flex items-center gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-1.5">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono text-sm font-bold w-6 text-center tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                      aria-label="Increase quantity"
                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Full Multi-Store Price Comparison Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {product.offers.length === 1
                      ? 'Verified Store Offer (1)'
                      : `Multi-Store Price Comparison (${product.offers.length})`}
                  </h2>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Select store to order or visit directly
                  </span>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden bg-white dark:bg-zinc-900">
                  {product.offers.map((offer, idx) => {
                    const selected = idx === selectedStoreIndex;
                    const isBest = idx === 0;
                    const isLightBadge = BRIGHT_BADGE_COLORS.has(
                      offer.storeColor.toUpperCase()
                    );
                    const safeHref = sanitizeExternalHttpsUrl(
                      offer.url,
                      `${product.title} ${offer.storeName}`
                    );

                    return (
                      <div
                        key={`${offer.storeName}-${idx}`}
                        className={`p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-colors ${
                          selected
                            ? 'bg-emerald-50/70 dark:bg-emerald-950/35'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedStoreIndex(idx)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              selected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-zinc-300 dark:border-zinc-600'
                            }`}
                          >
                            {selected && <Check className="w-2.5 h-2.5" />}
                          </span>

                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold shrink-0 ${
                              isLightBadge ? 'text-zinc-900' : 'text-white'
                            }`}
                            style={{ backgroundColor: offer.storeColor }}
                          >
                            {offer.storeShortCode}
                          </span>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {offer.storeName}
                              </span>
                              {isBest && (
                                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  · {t.bestDeal}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Truck className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {offer.delivery ||
                                  (offer.isEstimated
                                    ? 'Estimated store comparison · 2-5 days'
                                    : 'Verified live listing · Fast dispatch')}
                              </span>
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0 ms-auto">
                          <span className="font-mono tabular-nums text-sm font-bold text-zinc-950 dark:text-white">
                            {offer.formattedPrice}
                          </span>
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap"
                          >
                            <span>{t.visitStore}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSave(product)}
            className={`min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              isSaved
                ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
          >
            <Star
              className={`w-4 h-4 ${
                isSaved ? 'fill-amber-400 text-amber-500' : ''
              }`}
            />
            <span>{isSaved ? 'Saved' : 'Save to Starred'}</span>
          </button>

          <button
            type="button"
            onClick={handleAddCart}
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-[#DC4B57] text-[#C93B47] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4" />
                <span>Added to Cart</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>{t.addToCart}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartOrder(product, selectedStoreIndex, quantity);
            }}
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Start Order Now</span>
          </button>
        </div>
      </div>
    </div>
  );
};
