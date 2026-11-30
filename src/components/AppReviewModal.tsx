import React, { useEffect, useState } from 'react';
import { CheckCircle2, MessageSquarePlus, Star, X } from 'lucide-react';
import {
  computeAverageAppRating,
  getAppReviewsState,
  submitAppReview,
  type AppReviewsStorageState,
} from '../utils/reviewsStore';
import { PriceHubLogo } from './Logo';

interface AppReviewModalProps {
  open: boolean;
  defaultAuthorName?: string;
  triggerReason?: 'installed' | 'dwell' | 'manual';
  onClose: (dismissedWithoutSubmitting: boolean) => void;
  onReviewsStateChange?: (state: AppReviewsStorageState) => void;
}

export const AppReviewModal: React.FC<AppReviewModalProps> = ({
  open,
  defaultAuthorName = '',
  triggerReason = 'manual',
  onClose,
  onReviewsStateChange,
}) => {
  const [state, setState] = useState<AppReviewsStorageState>(() =>
    getAppReviewsState()
  );
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [author, setAuthor] = useState<string>(defaultAuthorName);
  const [comment, setComment] = useState<string>('');
  const [submittedNotice, setSubmittedNotice] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setState(getAppReviewsState());
      setAuthor((prev) => prev || defaultAuthorName);
      setSubmittedNotice(false);
      setFormError(null);
    }
  }, [open, defaultAuthorName]);

  if (!open) return null;

  const avgRating = computeAverageAppRating(state.reviews);
  const activeStars = hoverRating || rating;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!comment.trim()) {
      setFormError('Please write a brief comment about your experience.');
      return;
    }

    const next = submitAppReview({
      author: author.trim() || defaultAuthorName || 'PriceHub User',
      rating,
      comment: comment.trim(),
    });
    setState(next);
    setComment('');
    setSubmittedNotice(true);
    onReviewsStateChange?.(next);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-review-title"
    >
      <div
        className="fixed inset-0"
        onClick={() => onClose(!submittedNotice)}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden my-auto">
        {/* Amazon Deep Navy Header */}
        <div className="bg-[#131921] text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-[#232F3E]">
          <div className="flex items-center gap-3 min-w-0">
            <PriceHubLogo className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <h2
                id="app-review-title"
                className="font-display text-base sm:text-lg font-bold text-white truncate"
              >
                Rate PriceHub Global
              </h2>
              <p className="text-xs text-zinc-300 truncate">
                {triggerReason === 'installed'
                  ? 'Thanks for installing the app! How is your experience?'
                  : 'Share your rating & feedback on multi-store price comparisons'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(!submittedNotice)}
            aria-label="Close app review modal"
            className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-[#232F3E] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[80vh] overflow-y-auto space-y-5">
          {/* Live App Rating Summary */}
          <div className="rounded-xl border border-[#FF9900]/35 bg-[#FFF8EB] dark:bg-zinc-950 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="font-mono text-2xl font-extrabold text-[#0F1111] dark:text-white tabular-nums">
                {avgRating.toFixed(1)}
              </div>
              <div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= Math.round(avgRating)
                          ? 'fill-[#FF9900] text-[#FF9900]'
                          : 'text-zinc-300 dark:text-zinc-600'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                  Based on {state.reviews.length} user review
                  {state.reviews.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
            <span className="badge-amazon-deal px-2.5 py-1 rounded-md text-[11px] font-bold">
              Verified Feedback
            </span>
          </div>

          {submittedNotice && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Thank you! Your app rating and review have been saved.</span>
            </div>
          )}

          {/* Review Submission Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#0F1111] dark:text-zinc-200 mb-1.5">
                Tap a Star to Rate (1–5)
              </label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((starVal) => (
                  <button
                    key={starVal}
                    type="button"
                    onMouseEnter={() => setHoverRating(starVal)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(starVal)}
                    aria-label={`Rate ${starVal} star${starVal === 1 ? '' : 's'}`}
                    className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-transform active:scale-95 cursor-pointer"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        starVal <= activeStars
                          ? 'fill-[#FF9900] text-[#FF9900]'
                          : 'text-zinc-300 dark:text-zinc-600'
                      }`}
                    />
                  </button>
                ))}
                <span className="ms-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300 tabular-nums">
                  {activeStars}/5
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="app-review-author"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Your Name
              </label>
              <input
                id="app-review-author"
                type="text"
                maxLength={50}
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Ali R."
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-[#0F1111] dark:text-zinc-100 focus:outline-none focus:border-[#FF9900] focus:ring-2 focus:ring-[#FF9900]/30"
              />
            </div>

            <div>
              <label
                htmlFor="app-review-comment"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Write Your App Review *
              </label>
              <textarea
                id="app-review-comment"
                rows={3}
                maxLength={400}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How helpful are our Daraz, PriceOye, Telemart, OLX, AliExpress, Alibaba & Amazon price comparisons?"
                className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-[#0F1111] dark:text-zinc-100 focus:outline-none focus:border-[#FF9900] focus:ring-2 focus:ring-[#FF9900]/30 resize-none"
              />
            </div>

            {formError && (
              <p className="text-xs font-medium text-[#CC0C39] dark:text-rose-400">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="btn-amazon-orange flex-1 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>Submit App Review</span>
              </button>
              <button
                type="button"
                onClick={() => onClose(!submittedNotice)}
                className="px-4 py-2.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {submittedNotice ? 'Done' : 'Later'}
              </button>
            </div>
          </form>

          {/* Recent Community Reviews */}
          <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <h3 className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
              Recent User Reviews ({state.reviews.length})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto pe-1">
              {state.reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-[#EAEDED]/55 dark:bg-zinc-950 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0F1111] dark:text-zinc-100">
                      {rev.author}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3 h-3 ${
                            s <= rev.rating
                              ? 'fill-[#FF9900] text-[#FF9900]'
                              : 'text-zinc-300 dark:text-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {rev.comment}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
