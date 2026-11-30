import React, { useEffect, useRef, useState } from 'react';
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
import { sanitizeExternalHttpsUrl } from '../utils/security';

interface ProductCardProps {
  product: ProductResult;
  index: number;
  isSaved: boolean;
  isLiteMode?: boolean;
  onOpenDetail: (product: ProductResult) => void;
  onToggleSave: (product: ProductResult) => void;
  onOrderNow: (product: ProductResult) => void;
  t: TranslationStrings;
}

const BRIGHT_BADGE_COLORS = new Set(['#FEEE00', '#FACC15', '#FFE600']);

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  index,
  isSaved,
  isLiteMode = false,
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

  const previewOffers = product.offers.slice(0, 4);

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
      className={`group flex flex-col rounded-xl border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden transition-shadow duration-150 hover:shadow-md dark:hover:shadow-black/40 cursor-pointer text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        index >= 6 ? '[content-visibility:auto] [contain-intrinsic-size:430px]' : ''
      }`}
    >
      {/* Clean Product Photo Container + Top-Right Star/Favorite Button */}
      <div
        ref={imageBoxRef}
        className="relative h-36 sm:h-48 w-full bg-white overflow-hidden border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-center p-2.5 sm:p-4"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(product);
          }}
          aria-pressed={isSaved}
          aria-label={isSaved ? 'Remove from saved items' : 'Save item'}
          title={isSaved ? 'Saved' : 'Save to Favorites'}
          className={`absolute top-2 end-2 z-20 w-8 h-8 rounded-full border flex items-center justify-center transition-all cursor-pointer shadow-xs ${
            isSaved
              ? 'bg-amber-50 border-amber-300 text-amber-500 scale-105'
              : 'bg-white/90 border-zinc-200 text-zinc-400 hover:text-amber-500 hover:border-amber-300'
          }`}
        >
          <Star
            className={`w-4 h-4 ${
              isSaved ? 'fill-amber-400 text-amber-500' : ''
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

      {/* 2-Line Product Title, Lowest Price, Verified Stores & Rating */}
      <div className="px-2.5 sm:px-3.5 pt-2.5 pb-2 space-y-1">
        <h3 className="text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem]">
          {product.title}
        </h3>

        <div className="flex items-baseline justify-between gap-1.5 pt-0.5">
          <span className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white tracking-tight truncate">
            {product.formattedBestPrice}
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">{t.verifiedStores}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              {product.rating.toFixed(1)}
            </span>
            {product.reviewCount > 0 && (
              <span className="hidden sm:inline">
                ({product.reviewCount.toLocaleString()})
              </span>
            )}
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            {product.isTrending && product.offers.length === 1 && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                <Flame className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                <span>Trending</span>
              </span>
            )}
            <span className="truncate text-[10px] sm:text-[11px] text-zinc-500 dark:text-zinc-400">
              {product.offers.length}{' '}
              {product.offers.length === 1 ? 'store' : 'stores'}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Multi-Store Price Comparison List */}
      <div className="flex-1 border-t border-zinc-100 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/70 px-2.5 sm:px-3.5">
        {previewOffers.map((offer, offerIdx) => {
          const isBest =
            offer.storeName === product.bestStore &&
            offer.price === product.bestPrice;
          const isLightBadge = BRIGHT_BADGE_COLORS.has(
            offer.storeColor.toUpperCase()
          );
          const safeBrowserHref = sanitizeExternalHttpsUrl(
            offer.url,
            `${product.title} ${offer.storeName}`
          );

          return (
            <div
              key={`${product.id}-${offer.storeName}-${offerIdx}`}
              className="py-1.5 flex items-center justify-between gap-1.5"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-4 h-4 sm:w-5 sm:h-5 rounded flex items-center justify-center text-[8px] sm:text-[9px] font-bold shrink-0 ${
                    isLightBadge ? 'text-zinc-900' : 'text-white'
                  }`}
                  style={{ backgroundColor: offer.storeColor }}
                  aria-hidden="true"
                >
                  {offer.storeShortCode}
                </span>
                <span
                  className={`text-[11px] sm:text-xs truncate ${
                    isBest
                      ? 'text-zinc-900 dark:text-zinc-100 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {offer.storeName}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`font-mono tabular-nums text-[11px] sm:text-xs font-semibold whitespace-nowrap ${
                    isBest
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {offer.formattedPrice}
                </span>
                <a
                  href={safeBrowserHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`${t.visitStore} ${offer.storeName}`}
                  className="hidden sm:inline-flex items-center p-1 rounded text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>

      {/* Prominent Order Now Button */}
      <div className="p-2.5 sm:p-3 border-t border-zinc-100 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/40">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOrderNow(product);
          }}
          className="w-full min-h-[38px] sm:min-h-[40px] py-1.5 px-3 rounded-lg bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
          <span>{t.orderNow}</span>
        </button>
      </div>
    </article>
  );
};
