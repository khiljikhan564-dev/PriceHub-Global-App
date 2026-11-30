import React from 'react';
import { Award, PackageCheck, ShieldCheck, TrendingUp } from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import type { CategoryId } from '../types';

export type QuickServiceId =
  | 'ready_to_ship'
  | 'top_ranking'
  | 'new_arrivals'
  | 'best_price';

interface HeroSectionProps {
  activeCategory: CategoryId;
  activeService: QuickServiceId | null;
  onSelectCategory: (category: CategoryId) => void;
  onSelectService: (service: QuickServiceId) => void;
  t: TranslationStrings;
}

const CATEGORIES: CategoryId[] = [
  'all',
  'electronics',
  'smartphones',
  'laptops',
  'fashion',
  'home',
  'watches',
  'sports',
];

export const HeroSection: React.FC<HeroSectionProps> = ({
  activeCategory,
  activeService,
  onSelectCategory,
  onSelectService,
  t,
}) => {
  const services: Array<{
    id: QuickServiceId;
    label: string;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'ready_to_ship', label: t.readyToShip, icon: PackageCheck },
    { id: 'top_ranking', label: t.topRanking, icon: Award },
    { id: 'new_arrivals', label: t.newArrivals, icon: TrendingUp },
    { id: 'best_price', label: t.verifiedBestPrice, icon: ShieldCheck },
  ];

  return (
    <section className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70">
      {/* Horizontal Category Strip */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-2 pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              {t.categories[cat]}
            </button>
          );
        })}
      </div>

      {/* Quick Service Strip (4 compact icon actions) */}
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {services.map((svc) => {
          const Icon = svc.icon;
          const active = activeService === svc.id;
          return (
            <button
              key={svc.id}
              type="button"
              onClick={() => onSelectService(svc.id)}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                active
                  ? 'border-zinc-900 bg-zinc-900/5 dark:border-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-zinc-100 font-semibold'
                  : 'border-zinc-200/80 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-950/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active
                    ? 'text-[#DC4B57] dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <span className="truncate">{svc.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
