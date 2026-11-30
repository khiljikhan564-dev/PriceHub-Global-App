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
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[#232F3E] bg-[#131921]/98 text-white backdrop-blur-md shadow-lg"
    >
      <div className="max-w-4xl mx-auto px-1.5 sm:px-3 h-15 grid grid-cols-6 gap-1 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-1 rounded-xl transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] ${
                active
                  ? 'btn-amazon-orange font-bold'
                  : 'text-zinc-300 hover:text-white hover:bg-white/10'
              }`}
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 ${
                    active && tab.id === 'saved'
                      ? 'fill-[#0F1111] text-[#0F1111]'
                      : active
                        ? 'text-[#0F1111]'
                        : ''
                  }`}
                />
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-4 px-1 rounded-full badge-amazon-deal font-mono text-[10px] font-bold flex items-center justify-center tabular-nums leading-none">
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
