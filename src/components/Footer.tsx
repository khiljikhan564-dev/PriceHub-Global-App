import React from 'react';
import type { TranslationStrings } from '../data/translations';
import { PriceHubBrand } from './Logo';

interface FooterProps {
  t: TranslationStrings;
}

export const Footer: React.FC<FooterProps> = ({ t }) => {
  return (
    <footer className="border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950 mt-12">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <PriceHubBrand logoClassName="w-7 h-7" textClassName="text-sm" />
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {t.footerNote}
          </span>
        </div>

        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          © {new Date().getFullYear()} PriceHub Global
        </div>
      </div>
    </footer>
  );
};
