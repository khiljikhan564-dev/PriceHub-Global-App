import React from 'react';
import {
  CheckCircle2,
  Globe,
  LogOut,
  Package,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { LANGUAGES, type TranslationStrings } from '../data/translations';
import type { LanguageCode, OrderRecord } from '../types';
import { getTwoLanguagesForCountry } from '../utils/geoDetect';
import { PWAInstallButton } from './PWAInstallButton';

export type SettingsTab = 'account' | 'orders';

interface SettingsDrawerProps {
  open: boolean;
  activeTab: SettingsTab;
  onChangeTab: (tab: SettingsTab) => void;
  onClose: () => void;
  userEmail: string;
  countryCode: string;
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  orders: OrderRecord[];
  onLogout: () => void;
  t: TranslationStrings;
}

const PAYMENT_LABELS: Record<OrderRecord['paymentMethod'], string> = {
  cod: 'Cash on Delivery (COD)',
  card: 'Credit / Debit Card',
  bank_transfer: 'Bank Transfer',
  wallet: 'Digital Wallet',
  pay_after_delivery: 'Pay After Delivery (Inspection)',
};

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
  userEmail,
  countryCode,
  language,
  onSelectLanguage,
  orders,
  onLogout,
  t,
}) => {
  if (!open) return null;

  const allowedLangCodes = getTwoLanguagesForCountry(countryCode);
  const twoLanguages = allowedLangCodes
    .map((code) => LANGUAGES.find((l) => l.code === code))
    .filter((l): l is (typeof LANGUAGES)[number] => Boolean(l));

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.settingsLabel}
        className="relative z-10 w-full max-w-md h-full bg-white dark:bg-zinc-950 border-s border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-50">
            {t.settingsLabel}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs: Account & My Orders */}
        <div className="px-5 pt-3 pb-2 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => onChangeTab('account')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'account'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{t.accountProfileLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('orders')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>
                {t.myOrdersLabel} ({orders.length})
              </span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {activeTab === 'account' ? (
            <>
              {/* a) Logged-in User Profile */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-display font-bold text-sm shrink-0 uppercase">
                      {userEmail.slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Signed in as
                      </p>
                      <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {userEmail}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    {t.activeStatus}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onChangeTab('orders')}
                  className="w-full py-2 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{t.myOrdersLabel}</span>
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                    {orders.length} →
                  </span>
                </button>
              </div>

              {/* b) Language Switcher (Strictly 2 Languages: English + Local National Language) */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  <Globe className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t.selectLanguage}</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {twoLanguages.map((langOption) => {
                    const active = language === langOption.code;
                    return (
                      <button
                        key={langOption.code}
                        type="button"
                        onClick={() => onSelectLanguage(langOption.code)}
                        className={`p-3 rounded-xl border text-start transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                            : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="text-sm font-semibold">
                          {langOption.nativeName}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {langOption.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* c) Download / Install App */}
              <div className="pt-1">
                <PWAInstallButton label={t.downloadApp} fullWidth />
              </div>
            </>
          ) : (
            /* My Orders History Tab */
            <div className="space-y-3">
              {orders.length === 0 ? (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-900 p-8 text-center">
                  <Package className="w-9 h-9 text-zinc-400 mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {t.noOrdersTitle}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {t.noOrdersBody}
                  </p>
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2">
                      <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {order.id}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {order.status}
                      </span>
                    </div>

                    <div className="flex gap-3">
                      {order.productImageUrl && (
                        <div className="w-14 h-14 rounded-lg bg-white border border-zinc-200 dark:border-zinc-800 p-1 shrink-0 flex items-center justify-center">
                          <img
                            src={order.productImageUrl}
                            alt={order.productTitle}
                            referrerPolicy="no-referrer"
                            className="max-w-full max-h-full object-contain"
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                          {order.productTitle}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {order.storeName} · Qty {order.quantity}
                        </p>
                        <p className="font-mono text-sm font-bold text-zinc-950 dark:text-white">
                          {order.formattedTotal}
                        </p>
                      </div>
                    </div>

                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400 bg-stone-50 dark:bg-zinc-950 rounded-lg p-2.5 space-y-0.5">
                      <p className="font-medium text-zinc-700 dark:text-zinc-300">
                        {order.shipping.fullName} · {order.shipping.phoneCountryCode}{' '}
                        {order.shipping.phoneNumber}
                      </p>
                      <p>
                        {order.shipping.streetAddress}, {order.shipping.city}{' '}
                        {order.shipping.postalCode}
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400">
                        {PAYMENT_LABELS[order.paymentMethod]} ·{' '}
                        {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Bottom Red Logout Button */}
        <div className="p-5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
