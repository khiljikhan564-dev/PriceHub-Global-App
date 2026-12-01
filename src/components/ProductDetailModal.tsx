import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  MessageSquarePlus,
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
import {
  addProductReview,
  getMergedProductRating,
  getProductReviews,
  type ProductUserReview,
} from '../utils/reviewsStore';
import { resolveDirectStoreBrowserUrl } from '../utils/storeComparisons';

interface ProductDetailModalProps {
  product: ProductResult | null;
  isSaved: boolean;
  defaultReviewerName?: string;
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
  onReviewsUpdated?: () => void;
  t: TranslationStrings;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isSaved,
  defaultReviewerName = '',
  onClose,
  onToggleSave,
  onAddToCart,
  onStartOrder,
  onReviewsUpdated,
  t,
}) => {
  const [selectedStoreIndex, setSelectedStoreIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  // User Ratings & Review form state
  const [userReviews, setUserReviews] = useState<ProductUserReview[]>([]);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewHover, setReviewHover] = useState<number>(0);
  const [reviewerName, setReviewerName] = useState<string>(defaultReviewerName);
  const [reviewTitle, setReviewTitle] = useState<string>('');
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setSelectedStoreIndex(0);
      setQuantity(1);
      setJustAdded(false);
      setUserReviews(getProductReviews(product));
      setReviewRating(5);
      setReviewHover(0);
      setReviewerName((prev) => prev || defaultReviewerName);
      setReviewTitle('');
      setReviewComment('');
      setReviewFeedback(null);
      setReviewError(null);
    }
  }, [product, defaultReviewerName]);

  const mergedRating = useMemo(() => {
    if (!product) {
      return { averageRating: 4.5, totalCount: 0, userCount: 0 };
    }
    return getMergedProductRating(product, userReviews);
  }, [product, userReviews]);

  if (!product) return null;

  const activeOffer =
    product.offers[selectedStoreIndex] ?? product.offers[0] ?? null;
  const activeOfferHref = resolveDirectStoreBrowserUrl(
    activeOffer?.url,
    product.title,
    activeOffer?.storeName ?? product.bestStore
  );

  const handleAddCart = () => {
    onAddToCart(product, selectedStoreIndex, quantity);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewFeedback(null);

    if (!reviewComment.trim()) {
      setReviewError('Please write a review comment before submitting.');
      return;
    }

    const updated = addProductReview({
      product,
      author: reviewerName.trim() || defaultReviewerName || 'Verified Shopper',
      rating: reviewRating,
      title: reviewTitle.trim(),
      comment: reviewComment.trim(),
    });
    setUserReviews(updated);
    setReviewTitle('');
    setReviewComment('');
    setReviewFeedback('Your star rating and review have been posted.');
    onReviewsUpdated?.();
  };

  const activeStarValue = reviewHover || reviewRating;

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
        {/* Sticky Amazon Deep Navy Top Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#232F3E] flex items-center justify-between gap-3 bg-[#131921] text-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white hover:text-[#FFD814] cursor-pointer min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
            <span>Back</span>
          </button>

          <span className="text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#FF9900]" />
            <span>Buyer Protection · Live Store Comparison</span>
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-[#232F3E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-[#EAEDED]/40 dark:bg-zinc-950">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Large Product Image Gallery */}
            <div className="md:col-span-5 relative rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white p-6 flex items-center justify-center min-h-[240px] sm:min-h-[300px]">
              <button
                type="button"
                onClick={() => onToggleSave(product)}
                aria-pressed={isSaved}
                aria-label={isSaved ? 'Remove from saved' : 'Save to Starred'}
                className={`absolute top-3 end-3 w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  isSaved
                    ? 'btn-amazon-yellow'
                    : 'border bg-white border-zinc-200 text-zinc-400 hover:text-[#0F1111] hover:border-[#FF9900] shadow-xs'
                }`}
              >
                <Star
                  className={`w-5 h-5 ${
                    isSaved ? 'fill-[#0F1111] text-[#0F1111]' : ''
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

            {/* Product Overview & Store Comparison Breakdown */}
            <div className="md:col-span-7 space-y-4">
              <div className="space-y-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-bold text-[#232F3E] dark:text-zinc-200">
                    {product.brand}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="w-3.5 h-3.5 fill-[#FF9900] text-[#FF9900]" />
                    <strong className="text-[#0F1111] dark:text-zinc-100">
                      {mergedRating.averageRating.toFixed(1)}
                    </strong>
                    <span>({mergedRating.totalCount.toLocaleString()})</span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FF9900]" />
                    Buyer Protection
                  </span>
                </div>

                <h1 className="font-display text-lg sm:text-2xl font-bold text-[#0F1111] dark:text-zinc-50 leading-snug">
                  {product.title}
                </h1>
              </div>

              {activeOffer && (
                <div className="rounded-xl border border-[#FF9900]/50 bg-[#FFF8EB] dark:bg-zinc-900 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      Selected Store:{' '}
                      <strong className="text-[#0F1111] dark:text-white">
                        {activeOffer.storeName}
                      </strong>
                    </p>
                    <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                      <p className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#0F1111] dark:text-white">
                        {activeOffer.formattedPrice}
                      </p>
                      {product.formattedOriginalPrice && selectedStoreIndex === 0 && (
                        <span className="font-mono tabular-nums text-sm text-zinc-400 dark:text-zinc-500 line-through">
                          {product.formattedOriginalPrice}
                        </span>
                      )}
                      {selectedStoreIndex === 0 && (
                        <span className="badge-amazon-deal px-2 py-0.5 rounded text-[10px] font-bold">
                          {product.discountPercent
                            ? `${t.saveTag} ${product.discountPercent}% · ${t.lowestPrice}`
                            : t.lowestPrice}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quantity Selector */}
                  <div className="flex items-center gap-2.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl p-1.5">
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

              {/* Full Multi-Store Price Breakdown (Daraz, PriceOye, Telemart, OLX, AliExpress, Alibaba, Amazon) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-zinc-100">
                    Multi-Store Price Breakdown ({product.offers.length})
                  </h2>
                  <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                    Sorted cheapest first · Visit or order
                  </span>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200/80 dark:divide-zinc-800 overflow-hidden bg-white dark:bg-zinc-900">
                  {product.offers.map((offer, idx) => {
                    const selected = idx === selectedStoreIndex;
                    const isBest = idx === 0;
                    const safeHref = resolveDirectStoreBrowserUrl(
                      offer.url,
                      product.title,
                      offer.storeName
                    );

                    return (
                      <div
                        key={`${offer.storeName}-${idx}`}
                        className={`p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 transition-colors ${
                          selected
                            ? 'bg-[#FFF8EB] dark:bg-amber-950/25'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedStoreIndex(idx)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                              selected
                                ? 'btn-amazon-orange'
                                : 'border border-zinc-300 dark:border-zinc-600'
                            }`}
                          >
                            {selected && (
                              <Check className="w-2.5 h-2.5 text-[#0F1111]" />
                            )}
                          </span>

                          <span
                            className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-extrabold shrink-0 ${
                              isBest
                                ? 'badge-amazon-deal'
                                : 'bg-[#232F3E] text-white'
                            }`}
                          >
                            {offer.storeShortCode}
                          </span>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-zinc-100 truncate">
                                {offer.storeName}
                              </span>
                              {isBest && (
                                <span className="badge-amazon-deal inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold">
                                  Cheapest · {t.bestDeal}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                              <Truck className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                {offer.delivery ||
                                  (offer.isEstimated
                                    ? 'Store price comparison · Direct store search'
                                    : 'Verified live listing · Fast dispatch')}
                              </span>
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0 ms-auto">
                          <span
                            className={`font-mono tabular-nums text-sm font-extrabold ${
                              isBest
                                ? 'text-[#CC0C39] dark:text-rose-400'
                                : 'text-[#0F1111] dark:text-white'
                            }`}
                          >
                            {offer.formattedPrice}
                          </span>
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-[#FFD814] hover:border-[#F2C200] hover:text-[#0F1111] text-xs font-semibold text-[#0F1111] dark:text-zinc-200 whitespace-nowrap transition-colors"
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

          {/* Complete User Ratings & Reviews Section */}
          <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3.5">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#0F1111] dark:text-zinc-50">
                  Customer Ratings &amp; User Reviews
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Rate this product (1–5 stars) and share your store experience
                </p>
              </div>

              <div className="flex items-center gap-2.5 rounded-xl border border-[#FF9900]/40 bg-[#FFF8EB] dark:bg-zinc-950 px-3.5 py-2">
                <span className="font-mono text-xl font-extrabold text-[#0F1111] dark:text-white tabular-nums">
                  {mergedRating.averageRating.toFixed(1)}
                </span>
                <div>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= Math.round(mergedRating.averageRating)
                            ? 'fill-[#FF9900] text-[#FF9900]'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                    {mergedRating.totalCount.toLocaleString()} total ratings
                    {mergedRating.userCount > 0
                      ? ` · ${mergedRating.userCount} verified user review${
                          mergedRating.userCount === 1 ? '' : 's'
                        }`
                      : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              {/* Write a Review Form */}
              <form
                onSubmit={handleReviewSubmit}
                className="md:col-span-5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#F7F8F8] dark:bg-zinc-950 p-4 space-y-3"
              >
                <h3 className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-zinc-100">
                  Write a Customer Review
                </h3>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    Overall Rating (1–5 Stars)
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onMouseEnter={() => setReviewHover(s)}
                        onMouseLeave={() => setReviewHover(0)}
                        onClick={() => setReviewRating(s)}
                        aria-label={`Select ${s} star${s === 1 ? '' : 's'}`}
                        className="p-1 rounded-md hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            s <= activeStarValue
                              ? 'fill-[#FF9900] text-[#FF9900]'
                              : 'text-zinc-300 dark:text-zinc-600'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ms-1.5 text-xs font-bold text-[#0F1111] dark:text-zinc-200 tabular-nums">
                      {activeStarValue}/5
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prod-rev-name"
                    className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                  >
                    Your Name
                  </label>
                  <input
                    id="prod-rev-name"
                    type="text"
                    maxLength={50}
                    value={reviewerName}
                    onChange={(e) => setReviewerName(e.target.value)}
                    placeholder="e.g. Saad K."
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-[#0F1111] dark:text-zinc-100 focus:outline-none focus:border-[#FF9900]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prod-rev-title"
                    className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                  >
                    Headline (Optional)
                  </label>
                  <input
                    id="prod-rev-title"
                    type="text"
                    maxLength={100}
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder="e.g. Best price found on PriceOye!"
                    className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-[#0F1111] dark:text-zinc-100 focus:outline-none focus:border-[#FF9900]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prod-rev-comment"
                    className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                  >
                    Review Comment *
                  </label>
                  <textarea
                    id="prod-rev-comment"
                    rows={3}
                    maxLength={500}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share build quality, delivery speed, or price comparison notes..."
                    className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-[#0F1111] dark:text-zinc-100 focus:outline-none focus:border-[#FF9900] resize-none"
                  />
                </div>

                {reviewError && (
                  <p className="text-[11px] font-medium text-[#CC0C39] dark:text-rose-400">
                    {reviewError}
                  </p>
                )}
                {reviewFeedback && (
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{reviewFeedback}</span>
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-amazon-orange w-full py-2.5 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Submit Review</span>
                </button>
              </form>

              {/* Submitted Reviews List */}
              <div className="md:col-span-7 space-y-2.5">
                <h3 className="text-xs sm:text-sm font-bold text-[#0F1111] dark:text-zinc-100">
                  Shopper Reviews ({userReviews.length})
                </h3>

                {userReviews.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                    No written reviews yet for this product. Be the first to rate it and help other shoppers compare!
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pe-1">
                    {userReviews.map((rev) => (
                      <article
                        key={rev.id}
                        className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F1111] dark:text-zinc-100">
                            {rev.author}
                          </span>
                          <span className="text-[11px] text-zinc-400">
                            {new Date(rev.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'fill-[#FF9900] text-[#FF9900]'
                                    : 'text-zinc-300 dark:text-zinc-700'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-bold text-[#0F1111] dark:text-zinc-100">
                            {rev.title}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          {rev.comment}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-4 sm:px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleSave(product)}
            className={`min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              isSaved
                ? 'btn-amazon-yellow'
                : 'border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[#0F1111] dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
            }`}
          >
            <Star
              className={`w-4 h-4 ${
                isSaved ? 'fill-[#0F1111] text-[#0F1111]' : ''
              }`}
            />
            <span>{isSaved ? 'Saved' : 'Save to Starred'}</span>
          </button>

          <button
            type="button"
            onClick={handleAddCart}
            className="btn-amazon-yellow flex-1 min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4 text-[#0F1111]" />
                <span>Added to Cart</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4 text-[#0F1111]" />
                <span>{t.addToCart}</span>
              </>
            )}
          </button>

          <a
            href={activeOfferHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-amazon-orange flex-1 min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <span>
              Buy on {activeOffer?.storeName ?? product.bestStore}
            </span>
            <ExternalLink className="w-4 h-4 text-[#0F1111] shrink-0" />
          </a>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartOrder(product, selectedStoreIndex, quantity);
            }}
            aria-label="In-app express order"
            title="Express In-App Checkout"
            className="min-h-[44px] px-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[#0F1111] dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden md:inline">Express</span>
          </button>
        </div>
      </div>
    </div>
  );
};
