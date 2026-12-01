import React from 'react';
import { Star } from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import { PriceHubBrand } from './Logo';

interface FooterProps {
  t: TranslationStrings;
  onOpenAppReview?: () => void;
  appRatingAvg?: number;
  appRatingCount?: number;
}

export const Footer: React.FC<FooterProps> = ({
  t,
  onOpenAppReview,
  appRatingAvg = 4.9,
  appRatingCount = 2,
}) => {
  return (
    <footer className="bg-[#131921] text-white border-t border-[#232F3E] mt-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <PriceHubBrand
            logoClassName="w-7 h-7"
            textClassName="text-sm"
            onDarkHeader
          />
          <span className="text-white/30" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-zinc-300">{t.footerNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-300">
          {onOpenAppReview && (
            <button
              type="button"
              onClick={onOpenAppReview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#232F3E] hover:bg-[#2F3E52] border border-white/15 text-white font-semibold transition-colors cursor-pointer"
            >
              <Star className="w-3.5 h-3.5 fill-[#FF9900] text-[#FF9900]" />
              <span>{t.rateAppLabel}</span>
              <span className="font-mono text-[#FFD814] tabular-nums">
                {appRatingAvg.toFixed(1)} ({appRatingCount})
              </span>
            </button>
          )}
          <span>© {new Date().getFullYear()} PriceHub Global</span>
        </div>
      </div>
    </footer>
  );
};
