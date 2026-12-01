import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Flame,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
} from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import type { ProductResult } from '../types';
import { getMergedProductRating } from '../utils/reviewsStore';
import { resolveDirectStoreBrowserUrl } from '../utils/storeComparisons';

interface ProductCardProps {
  product: ProductResult;
  index: number;
  isSaved: boolean;
  isLiteMode?: boolean;
  reviewVersion?: number;
  onOpenDetail: (product: ProductResult) => void;
  onToggleSave: (product: ProductResult) => void;
  onOrderNow: (product: ProductResult) => void;
  t: TranslationStrings;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  index,
  isSaved,
  isLiteMode = false,
  reviewVersion = 0,
  onOpenDetail,
  onToggleSave,
  onOrderNow,
  t,
}) => {
  const isEager = isLiteMode ? index < 4 : index < 8;
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgFailed, setImgFailed] = useState(!product.imageUrl);
  const [watchTimeout, setWatchTimeout] = useState(isEager);

  const imageBoxRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const prevImageUrlRef = useRef<string>(product.imageUrl);

  useEffect(() => {
    if (!product.imageUrl) {
      prevImageUrlRef.current = '';
      setImgLoaded(false);
      setImgFailed(true);
      return;
    }
    if (prevImageUrlRef.current === product.imageUrl && imgLoaded) {
      return;
    }
    prevImageUrlRef.current = product.imageUrl;
    setImgFailed(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [product.imageUrl, imgLoaded]);

  useEffect(() => {
    if (isEager || imgLoaded || imgFailed) return;
    const node = imageBoxRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setWatchTimeout(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setWatchTimeout(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isEager, imgLoaded, imgFailed]);

  useEffect(() => {
    if (!watchTimeout || imgLoaded || imgFailed) return;
    const timeoutMs = isLiteMode ? 5000 : 3500;
    const timer = window.setTimeout(() => {
      setImgFailed(true);
    }, timeoutMs);
    return () => window.clearTimeout(timer);
  }, [watchTimeout, imgLoaded, imgFailed, isLiteMode]);

  const mergedRating = useMemo(
    () => getMergedProductRating(product),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [product, reviewVersion]
  );

  // Show all major Pakistani & global store comparisons sorted cheapest-first
  const comparisonOffers = product.offers.slice(0, 8);
  const bestOffer = comparisonOffers[0];
  const bestBrowserHref = resolveDirectStoreBrowserUrl(
    bestOffer?.url,
    product.title,
    bestOffer?.storeName ?? product.bestStore
  );
  const isJustAdded = Boolean(
    product.freshnessTier === 'new_minutes' || product.isNewListing
  );
  const savingsPct = useMemo(() => {
    if (typeof product.discountPercent === 'number' && product.discountPercent > 0) {
      return Math.round(product.discountPercent);
    }
    if (comparisonOffers.length < 2) return 0;
    const low = comparisonOffers[0].price;
    const high = comparisonOffers[comparisonOffers.length - 1].price;
    if (low <= 0 || high <= low) return 0;
    return Math.round(((high - low) / high) * 100);
  }, [comparisonOffers, product.discountPercent]);

  return (
    <article
      onClick={() => onOpenDetail(product)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDetail(product);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={product.title}
      className={`group flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden transition-shadow duration-150 hover:shadow-md dark:hover:shadow-black/40 cursor-pointer text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] ${
        index >= 6 ? '[content-visibility:auto] [contain-intrinsic-size:520px]' : ''
      }`}
    >
      {/* Pure White Product Photo Container + Amazon Deal Badge + Save Star */}
      <div
        ref={imageBoxRef}
        className="relative h-36 sm:h-48 w-full bg-white overflow-hidden border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-center p-2.5 sm:p-4"
      >
        {/* Top-Left Subtle New Deal / Just Added / Flash Sale / Deal Savings Label (never stacked) */}
        {product.badgeLabel || isJustAdded ? (
          <span className="badge-amazon-amber absolute top-2 start-2 z-20 px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-extrabold tracking-tight">
            {product.badgeLabel || t.justAdded}
            {savingsPct >= 5 ? ` · -${savingsPct}%` : ''}
          </span>
        ) : product.isFlashSale && savingsPct >= 10 ? (
          <span className="badge-amazon-deal absolute top-2 start-2 z-20 px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold tracking-tight">
            {t.flashSale} · -{savingsPct}%
          </span>
        ) : savingsPct >= 3 ? (
          <span className="badge-amazon-deal absolute top-2 start-2 z-20 px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold tracking-tight">
            {t.saveTag} {savingsPct}%
          </span>
        ) : (
          <span className="badge-amazon-deal absolute top-2 start-2 z-20 px-1.5 sm:px-2 py-0.5 rounded text-[10px] font-bold tracking-tight truncate max-w-[68%]">
            {product.bestStore}
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(product);
          }}
          aria-pressed={isSaved}
          aria-label={isSaved ? 'Remove from saved items' : 'Save item'}
          title={isSaved ? 'Saved' : 'Save to Favorites'}
          className={`absolute top-2 end-2 z-20 w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            isSaved
              ? 'btn-amazon-yellow scale-105'
              : 'border bg-white/95 border-zinc-200 text-zinc-400 hover:text-[#0F1111] hover:border-[#FF9900] shadow-xs'
          }`}
        >
          <Star
            className={`w-4 h-4 ${
              isSaved ? 'fill-[#0F1111] text-[#0F1111]' : ''
            }`}
          />
        </button>

        {!imgFailed && !imgLoaded && (
          <div
            className="absolute inset-2.5 sm:inset-3 rounded-lg bg-zinc-100/90"
            aria-hidden="true"
          />
        )}

        {!imgFailed && product.imageUrl ? (
          <img
            ref={imgRef}
            src={product.imageUrl}
            alt={product.title}
            loading={isEager ? 'eager' : 'lazy'}
            decoding="async"
            fetchPriority={isEager ? 'high' : isLiteMode ? 'low' : 'auto'}
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className="relative z-10 max-w-full max-h-full object-contain"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400">
            <ShoppingBag className="w-8 h-8 mb-1" strokeWidth={1.5} />
            <span className="text-[11px] font-medium text-zinc-500 text-center line-clamp-1 px-2">
              {product.brand}
            </span>
          </div>
        )}
      </div>

      {/* Product Title, Lowest Price, Verified Badge & Merged User Rating */}
      <div className="px-2.5 sm:px-3.5 pt-2.5 pb-2 space-y-1">
        <h3 className="text-xs sm:text-sm font-semibold text-[#0F1111] dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem]">
          {product.title}
        </h3>

        <div className="flex items-baseline justify-between gap-1.5 pt-0.5">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-[#0F1111] dark:text-white tracking-tight truncate">
              {product.formattedBestPrice}
            </span>
            {product.formattedOriginalPrice && (
              <span className="font-mono tabular-nums text-[11px] text-zinc-400 dark:text-zinc-500 line-through truncate">
                {product.formattedOriginalPrice}
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-semibold text-[#232F3E] dark:text-zinc-300 shrink-0">
            <ShieldCheck className="w-3 h-3 text-[#FF9900] shrink-0" />
            <span className="hidden sm:inline">{t.verifiedStores}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Star className="w-3.5 h-3.5 fill-[#FF9900] text-[#FF9900] shrink-0" />
            <span className="font-bold text-[#0F1111] dark:text-zinc-200">
              {mergedRating.averageRating.toFixed(1)}
            </span>
            {mergedRating.totalCount > 0 && (
              <span>({mergedRating.totalCount.toLocaleString()})</span>
            )}
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            {product.isTrending && product.offers.length === 1 && (
              <span className="badge-amazon-deal inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0">
                <Flame className="w-2.5 h-2.5 shrink-0" />
                <span>Trending</span>
              </span>
            )}
            <span className="truncate text-[10px] sm:text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {product.offers.length}{' '}
              {product.offers.length === 1 ? t.storesSingular : t.storesPlural}
            </span>
          </div>
        </div>
      </div>

      {/* Verified Available Store Breakdown Directly Under Every Product */}
      <div className="flex-1 border-t border-zinc-200/80 dark:border-zinc-800 bg-[#F7F8F8] dark:bg-zinc-950/60 px-2.5 sm:px-3 py-1.5">
        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 pb-1">
          <span>
            {comparisonOffers.length > 1
              ? t.storeComparisonLabel
              : t.verifiedStoreLabel}
          </span>
          <span className="text-[#CC0C39] dark:text-rose-400">
            {comparisonOffers.length > 1
              ? t.cheapestFirstLabel
              : t.inStockLabel}
          </span>
        </div>
        <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
          {comparisonOffers.map((offer, offerIdx) => {
            const isCheapest = offerIdx === 0;
            const safeBrowserHref = resolveDirectStoreBrowserUrl(
              offer.url,
              product.title,
              offer.storeName
            );

            return (
              <a
                key={`${product.id}-${offer.storeName}-${offerIdx}`}
                href={safeBrowserHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label={`${t.visitStore} ${offer.storeName} for ${product.title}`}
                title={`Open ${product.title} on ${offer.storeName} in browser`}
                className="py-1.5 -mx-1 px-1 rounded flex items-center justify-between gap-1 hover:bg-[#FFF8EB] dark:hover:bg-zinc-900 transition-colors group/store"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`w-5 h-4 rounded flex items-center justify-center text-[8px] font-extrabold shrink-0 ${
                      isCheapest
                        ? 'badge-amazon-deal'
                        : 'bg-[#232F3E] text-white'
                    }`}
                    aria-hidden="true"
                  >
                    {offer.storeShortCode}
                  </span>
                  <span
                    className={`text-[11px] truncate group-hover/store:underline ${
                      isCheapest
                        ? 'text-[#0F1111] dark:text-white font-bold'
                        : 'text-zinc-700 dark:text-zinc-300 font-medium'
                    }`}
                  >
                    {offer.storeName}
                  </span>
                  {isCheapest && (
                    <span className="hidden sm:inline-block px-1 py-px rounded text-[9px] font-bold bg-[#CC0C39] text-white shrink-0">
                      {t.lowestTag}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className={`font-mono tabular-nums text-[11px] whitespace-nowrap ${
                      isCheapest
                        ? 'text-[#CC0C39] dark:text-rose-400 font-extrabold'
                        : 'text-[#0F1111] dark:text-zinc-200 font-semibold'
                    }`}
                  >
                    {offer.formattedPrice}
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 group-hover/store:bg-[#FFD814] group-hover/store:border-[#F2C200] group-hover/store:text-[#0F1111] text-[10px] font-semibold text-zinc-700 dark:text-zinc-200 transition-colors">
                    <span className="hidden sm:inline">{t.goAction}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </div>

      {/* Prominent Browser-Direct Order Now / Buy Link + Quick Express Order */}
      <div className="p-2.5 sm:p-3 border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center gap-1.5">
        <a
          href={bestBrowserHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title={`Buy on ${product.bestStore} directly in browser`}
          className="btn-amazon-orange flex-1 min-h-[38px] sm:min-h-[40px] py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900]"
        >
          <span>{t.orderNow}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#0F1111]" />
        </a>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOrderNow(product);
          }}
          aria-label={`Quick express checkout for ${product.title}`}
          title="Express In-App Checkout"
          className="btn-amazon-yellow min-h-[38px] sm:min-h-[40px] px-2.5 rounded-lg flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] shrink-0"
        >
          <ShoppingCart className="w-4 h-4 text-[#0F1111]" />
        </button>
      </div>
    </article>
  );
};
