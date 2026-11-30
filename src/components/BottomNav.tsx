import React from 'react';
import {
  Gift,
  Home,
  Package,
  Settings,
  ShoppingCart,
  Star,
} from 'lucide-react';
import type { TranslationStrings } from '../data/translations';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  savedCount: number;
  cartCount: number;
  ordersCount: number;
  t: TranslationStrings;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  savedCount,
  cartCount,
  ordersCount,
  t,
}) => {
  const tabs: Array<{
    id: AppTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'rewards', label: t.navRewards, icon: Gift },
    { id: 'saved', label: t.navSaved, icon: Star, badge: savedCount },
    { id: 'cart', label: t.navCart, icon: ShoppingCart, badge: cartCount },
    { id: 'orders', label: t.navOrders, icon: Package, badge: ordersCount },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md"
    >
      <div className="max-w-4xl mx-auto px-1.5 sm:px-3 h-15 grid grid-cols-6 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                active
                  ? 'text-[#D44450] dark:text-rose-400 font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 ${
                    active && tab.id === 'saved'
                      ? 'fill-amber-400 text-amber-500'
                      : ''
                  }`}
                />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-zinc-950 font-mono text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] sm:text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
