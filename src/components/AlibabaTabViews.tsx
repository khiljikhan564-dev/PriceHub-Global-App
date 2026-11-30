import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  History,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Minus,
  Moon,
  Package,
  Plus,
  Save,
  Shield,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Sun,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { formatLocalPrice } from '../data/countries';
import { DIAL_COUNTRY_OPTIONS } from '../data/dialCodes';
import { LANGUAGES, type TranslationStrings } from '../data/translations';
import type {
  AlertPreferences,
  CartItem,
  CountryInfo,
  LanguageCode,
  OrderRecord,
  ProductResult,
  SecurityPreferences,
  UserProfile,
} from '../types';
import { getTwoLanguagesForCountry } from '../utils/geoDetect';
import {
  formatPlatformFee,
  getPaymentRuleForStores,
} from '../utils/paymentRules';
import { validatePasswordStrength } from '../utils/security';
import { resolveDirectStoreBrowserUrl } from '../utils/storeComparisons';
import { PWAInstallButton } from './PWAInstallButton';

interface SavedViewProps {
  savedItems: ProductResult[];
  onOpenDetail: (product: ProductResult) => void;
  onRemoveItem: (product: ProductResult) => void;
  onAddToCart: (product: ProductResult) => void;
  onOrderItem: (product: ProductResult) => void;
  onBrowseHome: () => void;
  t: TranslationStrings;
}

export const SavedView: React.FC<SavedViewProps> = ({
  savedItems,
  onOpenDetail,
  onRemoveItem,
  onAddToCart,
  onOrderItem,
  onBrowseHome,
  t,
}) => {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
          <Star className="w-5 h-5 fill-[#FF9900] text-[#FF9900]" />
          <span>
            {t.savedItemsLabel} ({savedItems.length})
          </span>
        </h1>
      </div>

      {savedItems.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center max-w-lg mx-auto my-8">
          <Star className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            {t.noSavedTitle}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            {t.noSavedBody}
          </p>
          <button
            type="button"
            onClick={onBrowseHome}
            className="btn-amazon-orange mt-5 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-all"
          >
            Browse Products
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {savedItems
            .filter((p, i, arr) => arr.findIndex((x) => x.id === p.id) === i)
            .map((product) => (
            <div
              key={product.id}
              onClick={() => onOpenDetail(product)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden flex flex-col cursor-pointer hover:shadow-md transition-shadow"
            >
              <div className="h-40 bg-white border-b border-zinc-100 dark:border-zinc-800 p-3 flex items-center justify-center relative">
                {product.imageUrl ? (
                  <img
                    src={product.imageUrl}
                    alt={product.title}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain"
                  />
                ) : (
                  <ShoppingBag className="w-8 h-8 text-zinc-400" />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveItem(product);
                  }}
                  aria-label={t.removeLabel}
                  className="absolute top-2.5 end-2.5 p-1.5 rounded-full bg-white border border-zinc-200 text-zinc-400 hover:text-zinc-900 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {product.title}
                  </h3>
                  <p className="font-mono text-base font-bold text-zinc-950 dark:text-white">
                    {product.formattedBestPrice}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {product.bestStore}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddToCart(product);
                    }}
                    className="btn-amazon-yellow py-2 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors shrink-0"
                  >
                    {t.addToCart}
                  </button>
                  <a
                    href={resolveDirectStoreBrowserUrl(
                      product.offers[0]?.url,
                      product.title,
                      product.bestStore
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="btn-amazon-orange flex-1 py-2 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-all inline-flex items-center justify-center gap-1"
                  >
                    <span>{t.orderNow}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOrderItem(product);
                    }}
                    aria-label={`Express checkout for ${product.title}`}
                    title="Express In-App Checkout"
                    className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

interface CartViewProps {
  cartItems: CartItem[];
  selectedCountry: CountryInfo;
  onUpdateQuantity: (cartItemId: string, delta: number) => void;
  onSelectStore: (cartItemId: string, storeIndex: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onCheckoutCart: () => void;
  onBrowseHome: () => void;
  t: TranslationStrings;
}

export const CartView: React.FC<CartViewProps> = ({
  cartItems,
  selectedCountry,
  onUpdateQuantity,
  onSelectStore,
  onRemoveItem,
  onCheckoutCart,
  onBrowseHome,
  t,
}) => {
  const subtotal = cartItems.reduce((sum, item) => {
    const offer = item.product.offers[item.storeIndex] ?? item.product.offers[0];
    return sum + (offer ? offer.price * item.quantity : 0);
  }, 0);

  const selectedStoreNames = cartItems
    .map(
      (item) =>
        (item.product.offers[item.storeIndex] ?? item.product.offers[0])?.storeName || ''
    )
    .filter(Boolean);
  const cartPaymentRule = getPaymentRuleForStores(selectedStoreNames);

  const freeThreshold = 100 * selectedCountry.rateFromUSD;
  const shippingFee =
    cartItems.length === 0 || subtotal >= freeThreshold
      ? 0
      : 4.99 * selectedCountry.rateFromUSD;
  const { amount: platformFee, formatted: formattedPlatformFee } =
    formatPlatformFee(selectedCountry);
  const total =
    cartItems.length === 0 ? 0 : subtotal + shippingFee + platformFee;

  const formattedSubtotal = formatLocalPrice(
    subtotal,
    selectedCountry.currency,
    selectedCountry.currencySymbol
  );
  const formattedShipping =
    shippingFee === 0
      ? 'Free'
      : formatLocalPrice(
          shippingFee,
          selectedCountry.currency,
          selectedCountry.currencySymbol
        );
  const formattedTotal = formatLocalPrice(
    total,
    selectedCountry.currency,
    selectedCountry.currencySymbol
  );

  return (
    <section className="space-y-4">
      <h1 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
        <ShoppingCart className="w-5 h-5 text-zinc-900 dark:text-zinc-100" />
        <span>
          {t.cartLabel} ({cartItems.reduce((s, i) => s + i.quantity, 0)})
        </span>
      </h1>

      {cartItems.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center max-w-lg mx-auto my-8">
          <ShoppingCart className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Your shopping cart is empty
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            Tap any product to compare stores and add items to your cart.
          </p>
          <button
            type="button"
            onClick={onBrowseHome}
            className="btn-amazon-orange mt-5 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-all"
          >
            Explore Deals
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {cartItems.map((item) => {
              const offer =
                item.product.offers[item.storeIndex] ?? item.product.offers[0];
              if (!offer) return null;
              const lineTotal = formatLocalPrice(
                offer.price * item.quantity,
                selectedCountry.currency,
                selectedCountry.currencySymbol
              );

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex flex-col sm:flex-row gap-4"
                >
                  <div className="w-20 h-20 rounded-lg bg-white border border-zinc-200 dark:border-zinc-800 p-1.5 shrink-0 flex items-center justify-center">
                    {item.product.imageUrl ? (
                      <img
                        src={item.product.imageUrl}
                        alt={item.product.title}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-full object-contain"
                      />
                    ) : (
                      <ShoppingBag className="w-7 h-7 text-zinc-400" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                        {item.product.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        aria-label={t.removeLabel}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Store Selection inside Cart */}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-xs text-zinc-500 dark:text-zinc-400">
                        Store:
                      </label>
                      <select
                        value={item.storeIndex}
                        onChange={(e) =>
                          onSelectStore(item.id, Number(e.target.value))
                        }
                        className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-yellow-400"
                      >
                        {item.product.offers.map((opt, idx) => (
                          <option key={`${opt.storeName}-${idx}`} value={idx}>
                            {opt.storeName} — {opt.formattedPrice}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2 border border-zinc-200 dark:border-zinc-700 rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, -1)}
                          aria-label="Decrease quantity"
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-xs font-bold w-6 text-center tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateQuantity(item.id, 1)}
                          aria-label="Increase quantity"
                          className="w-7 h-7 rounded flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="text-end">
                        <p className="font-mono text-base font-bold text-zinc-950 dark:text-white tabular-nums">
                          {lineTotal}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4 lg:sticky lg:top-20">
            <h2 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-50">
              Order Summary
            </h2>

            {/* Store-Specific Payment Rule Hint */}
            <div className="rounded-xl border border-[#FF9900]/40 bg-[#FFF8EB] dark:bg-amber-950/20 text-[#0F1111] dark:text-zinc-200 px-3 py-2.5 flex items-start gap-2 text-xs">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FF9900]" />
              <div>
                <p className="font-bold">{cartPaymentRule.badgeLabel}</p>
                <p className="mt-0.5 text-[11px] opacity-90">
                  {cartPaymentRule.ruleNotice}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Subtotal
                </span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {formattedSubtotal}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Shipping Estimate
                </span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {formattedShipping}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500 dark:text-zinc-400">
                  Platform Service Fee
                </span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                  {formattedPlatformFee}
                </span>
              </div>
              <div className="flex justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800 text-base">
                <span className="font-bold text-zinc-900 dark:text-zinc-50">
                  Total
                </span>
                <span className="font-mono font-extrabold text-zinc-950 dark:text-white">
                  {formattedTotal}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckoutCart}
              className="btn-amazon-orange w-full py-3 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </aside>
        </div>
      )}
    </section>
  );
};

interface OrdersViewProps {
  orders: OrderRecord[];
  onBrowseHome: () => void;
  t: TranslationStrings;
}

const PAYMENT_LABELS: Record<OrderRecord['paymentMethod'], string> = {
  cod: 'Cash on Delivery (COD)',
  pay_after_delivery: 'Pay After Delivery / Inspection',
  card: 'Credit / Debit Card',
  bank_transfer: 'Bank Transfer',
  wallet: 'Escrow / Digital Wallet',
};

export const OrdersView: React.FC<OrdersViewProps> = ({
  orders,
  onBrowseHome,
  t,
}) => {
  return (
    <section className="space-y-4">
      <h1 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
        <Package className="w-5 h-5 text-zinc-900 dark:text-zinc-100" />
        <span>
          {t.myOrdersLabel} ({orders.length})
        </span>
      </h1>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-10 text-center max-w-lg mx-auto my-8">
          <Package className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
          <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            {t.noOrdersTitle}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            {t.noOrdersBody}
          </p>
          <button
            type="button"
            onClick={onBrowseHome}
            className="btn-amazon-orange mt-5 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-all"
          >
            Start Shopping
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {orders.map((order) => (
            <article
              key={order.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 dark:border-zinc-800 pb-2.5">
                <div>
                  <span className="font-mono text-sm font-bold text-zinc-950 dark:text-white">
                    {order.id}
                  </span>
                  <span className="ms-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <span className="badge-amazon-amber inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {order.status}
                </span>
              </div>

              {/* Live Order Tracking Progress */}
              <div className="grid grid-cols-3 gap-2 text-[11px] font-medium">
                <div className="flex items-center gap-1 text-zinc-800 dark:text-zinc-200">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Confirmed</span>
                </div>
                <div className="flex items-center gap-1 text-zinc-800 dark:text-zinc-200">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Store Verified</span>
                </div>
                <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                  <Truck className="w-3.5 h-3.5 shrink-0" />
                  <span>Preparing Dispatch</span>
                </div>
              </div>

              <div className="flex gap-3">
                {order.productImageUrl && (
                  <div className="w-16 h-16 rounded-lg bg-white border border-zinc-200 dark:border-zinc-800 p-1.5 shrink-0 flex items-center justify-center">
                    <img
                      src={order.productImageUrl}
                      alt={order.productTitle}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {order.productTitle}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {order.storeName} · Qty {order.quantity}
                    {order.formattedPlatformFee
                      ? ` · Fee ${order.formattedPlatformFee}`
                      : ''}
                  </p>
                  <p className="font-mono text-base font-bold text-zinc-950 dark:text-white">
                    {order.formattedTotal}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-stone-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 p-3 text-xs text-zinc-600 dark:text-zinc-400 space-y-1">
                <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                  {order.shipping.fullName} · {order.shipping.phoneCountryCode}{' '}
                  {order.shipping.phoneNumber}
                </p>
                <p>
                  {order.shipping.streetAddress}, {order.shipping.city}{' '}
                  {order.shipping.postalCode}
                </p>
                <p className="text-zinc-500">
                  {PAYMENT_LABELS[order.paymentMethod]}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

const SUPPORTED_DEFAULT_CURRENCIES = [
  { code: 'PKR', label: 'PKR (Rs) — Pakistani Rupee' },
  { code: 'USD', label: 'USD ($) — US Dollar' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'SAR', label: 'SAR — Saudi Riyal' },
  { code: 'EUR', label: 'EUR (€) — Euro' },
  { code: 'GBP', label: 'GBP (£) — British Pound' },
  { code: 'INR', label: 'INR (₹) — Indian Rupee' },
  { code: 'CAD', label: 'CAD (CA$) — Canadian Dollar' },
  { code: 'AUD', label: 'AUD (A$) — Australian Dollar' },
  { code: 'CNY', label: 'CNY (¥) — Chinese Yuan' },
  { code: 'JPY', label: 'JPY (¥) — Japanese Yen' },
  { code: 'TRY', label: 'TRY (₺) — Turkish Lira' },
  { code: 'SGD', label: 'SGD (S$) — Singapore Dollar' },
  { code: 'MYR', label: 'MYR (RM) — Malaysian Ringgit' },
  { code: 'BRL', label: 'BRL (R$) — Brazilian Real' },
];

interface ToggleSwitchProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}

const SettingsToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
      <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
        {label}
      </div>
      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
        {description}
      </div>
    </label>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onToggle(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF9900] ${
        checked ? 'btn-amazon-orange' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full shadow transition-transform ${
          checked
            ? 'translate-x-6 rtl:-translate-x-6 bg-[#0F1111]'
            : 'translate-x-1 rtl:-translate-x-1 bg-white'
        }`}
      />
    </button>
  </div>
);

interface SettingsViewProps {
  userEmail: string;
  countryCode: string;
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  isDark: boolean;
  onToggleDark: () => void;
  savedCount: number;
  ordersCount: number;
  userProfile: UserProfile;
  alertPreferences: AlertPreferences;
  securityPreferences: SecurityPreferences;
  onSaveProfile: (profile: UserProfile) => Promise<void>;
  onUpdateAlerts: (alerts: AlertPreferences) => Promise<void>;
  onToggleTwoFactor: (enabled: boolean) => Promise<void>;
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  onClearSearchHistory: () => Promise<void>;
  onClearAppCache: () => void;
  onGoToSaved: () => void;
  onGoToOrders: () => void;
  onLogout: () => void;
  onOpenAppReview?: () => void;
  onAppInstalled?: () => void;
  appRatingAvg?: number;
  appRatingCount?: number;
  t: TranslationStrings;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  userEmail,
  countryCode,
  language,
  onSelectLanguage,
  isDark,
  onToggleDark,
  savedCount,
  ordersCount,
  userProfile,
  alertPreferences,
  securityPreferences,
  onSaveProfile,
  onUpdateAlerts,
  onToggleTwoFactor,
  onChangePassword,
  onClearSearchHistory,
  onClearAppCache,
  onGoToSaved,
  onGoToOrders,
  onLogout,
  onOpenAppReview,
  onAppInstalled,
  appRatingAvg = 4.9,
  appRatingCount = 2,
  t,
}) => {
  const allowedLangCodes = getTwoLanguagesForCountry(countryCode);
  const twoLanguages = allowedLangCodes
    .map((code) => LANGUAGES.find((l) => l.code === code))
    .filter((l): l is (typeof LANGUAGES)[number] => Boolean(l));

  // Category 1: Account & Profile form state
  const [fullName, setFullName] = useState(userProfile.fullName);
  const [profileEmail, setProfileEmail] = useState(
    userProfile.email || userEmail
  );
  const [phoneCountryCode, setPhoneCountryCode] = useState(
    userProfile.phoneCountryCode || '+1'
  );
  const [phoneNumber, setPhoneNumber] = useState(userProfile.phoneNumber);
  const [deliveryAddress, setDeliveryAddress] = useState(
    userProfile.deliveryAddress
  );
  const [defaultCurrency, setDefaultCurrency] = useState(
    userProfile.defaultCurrency || 'USD'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<string | null>(null);

  // Category 3: Change Password state
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);

  useEffect(() => {
    setFullName(userProfile.fullName);
    setProfileEmail(userProfile.email || userEmail);
    setPhoneCountryCode(userProfile.phoneCountryCode || '+1');
    setPhoneNumber(userProfile.phoneNumber);
    setDeliveryAddress(userProfile.deliveryAddress);
    setDefaultCurrency(userProfile.defaultCurrency || 'USD');
  }, [userProfile, userEmail]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      await onSaveProfile({
        fullName: fullName.trim(),
        email: profileEmail.trim().toLowerCase(),
        phoneCountryCode: phoneCountryCode.trim(),
        phoneNumber: phoneNumber.trim(),
        deliveryAddress: deliveryAddress.trim(),
        defaultCurrency,
      });
      setProfileFeedback('Account profile & currency updated.');
    } catch (err: unknown) {
      setProfileFeedback(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    const strength = validatePasswordStrength(newPassword);
    if (!strength.isStrong) {
      setPasswordFeedback({
        type: 'err',
        msg: 'New password must be 8+ chars with uppercase, lowercase, number, and symbol.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: 'err',
        msg: 'New password and confirmation do not match.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
      setPasswordFeedback({
        type: 'ok',
        msg: 'Password updated successfully.',
      });
    } catch (err: unknown) {
      setPasswordFeedback({
        type: 'err',
        msg:
          err instanceof Error ? err.message : 'Could not update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const displayHandle =
    userProfile.fullName ||
    userProfile.email ||
    (userProfile.phoneNumber
      ? `${userProfile.phoneCountryCode} ${userProfile.phoneNumber}`
      : userEmail);

  return (
    <section className="max-w-3xl mx-auto space-y-5 pb-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-50">
          {t.settingsLabel}
        </h1>
        <span className="badge-amazon-amber inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold">
          <ShieldCheck className="w-4 h-4" />
          {t.activeStatus}
        </span>
      </div>

      {/* Quick Account Summary Header Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="bg-[#131921] text-[#FFD814] border border-[#FF9900]/40 w-12 h-12 rounded-xl flex items-center justify-center font-display font-bold text-base shrink-0 uppercase">
            {displayHandle.slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Signed in PriceHub Global Member
            </p>
            <p className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
              {displayHandle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onGoToSaved}
            className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-start cursor-pointer"
          >
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {t.savedItemsLabel}
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {savedCount}
            </div>
          </button>
          <button
            type="button"
            onClick={onGoToOrders}
            className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-start cursor-pointer"
          >
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              {t.myOrdersLabel}
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-50">
              {ordersCount}
            </div>
          </button>
        </div>
      </div>

      {/* CATEGORY 1: Account & Profile Settings */}
      <form
        onSubmit={handleProfileSubmit}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <User className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
          <span>1. Account &amp; Profile Settings</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-sm focus:outline-none focus:border-yellow-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Email Address
            </label>
            <input
              type="email"
              value={profileEmail}
              onChange={(e) => setProfileEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-sm focus:outline-none focus:border-yellow-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              International Phone Number
            </label>
            <div className="flex gap-2">
              <select
                value={phoneCountryCode}
                onChange={(e) => setPhoneCountryCode(e.target.value)}
                aria-label="Country dial code"
                className="w-28 h-10 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 font-mono text-xs focus:outline-none focus:border-yellow-400"
              >
                {DIAL_COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.dialCode}>
                    {c.flag} {c.dialCode} ({c.code})
                  </option>
                ))}
              </select>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="300 1234567"
                className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-sm focus:outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Default Currency
            </label>
            <select
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-sm font-medium focus:outline-none focus:border-yellow-400"
            >
              {SUPPORTED_DEFAULT_CURRENCIES.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Saved Delivery / Region Address
            </label>
            <input
              type="text"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="House / Street / City / Region"
              className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-sm focus:outline-none focus:border-yellow-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
            {profileFeedback && (
              <span className="inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {profileFeedback}
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="btn-amazon-orange px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>

      {/* CATEGORY 2: Alerts & Notification Settings */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <Bell className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
          <span>2. Alerts &amp; Notification Settings</span>
        </div>

        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          <SettingsToggleSwitch
            id="alert-price-drop"
            label="Price Drop Alerts"
            description="Notify immediately when saved items drop to a new lowest price."
            checked={alertPreferences.priceDropAlerts}
            onToggle={(next) =>
              onUpdateAlerts({ ...alertPreferences, priceDropAlerts: next })
            }
          />
          <SettingsToggleSwitch
            id="alert-global-deals"
            label="Global Deal &amp; Discount Notifications"
            description="Flash discounts across Amazon, Alibaba, Daraz, Noon, and local stores."
            checked={alertPreferences.globalDealNotifications}
            onToggle={(next) =>
              onUpdateAlerts({
                ...alertPreferences,
                globalDealNotifications: next,
              })
            }
          />
          <SettingsToggleSwitch
            id="alert-account-activity"
            label="Account Activity Alerts"
            description="Security sign-in notices, password updates, and #PHG order confirmations."
            checked={alertPreferences.accountActivityAlerts}
            onToggle={(next) =>
              onUpdateAlerts({
                ...alertPreferences,
                accountActivityAlerts: next,
              })
            }
          />
        </div>
      </div>

      {/* CATEGORY 3: Security & Privacy Settings */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-zinc-50 border-b border-zinc-100 dark:border-zinc-800 pb-3">
          <Shield className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
          <span>3. Security &amp; Privacy Settings</span>
        </div>

        <SettingsToggleSwitch
          id="security-2fa"
          label="Two-Step Verification (2FA)"
          description="Require 6-digit OTP verification when signing in from new devices."
          checked={securityPreferences.twoFactorEnabled}
          onToggle={(next) => onToggleTwoFactor(next)}
        />

        {/* Change Password Accordion */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
              <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Change Password
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowPasswordForm((prev) => !prev);
                setPasswordFeedback(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {showPasswordForm ? 'Close' : 'Update Password'}
            </button>
          </div>

          {passwordFeedback && (
            <p
              className={`text-xs font-medium ${
                passwordFeedback.type === 'ok'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {passwordFeedback.msg}
            </p>
          )}

          {showPasswordForm && (
            <form onSubmit={handlePasswordSubmit} className="space-y-2.5 pt-1">
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPasswords ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password (leave blank if phone-only)"
                  className="w-full h-9 ps-8 pe-9 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:border-yellow-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  {showPasswords ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password (8+ chars, upper, lower, digit, symbol)"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:border-yellow-400"
              />
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs focus:outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={savingPassword}
                className="btn-amazon-orange w-full py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 transition-all"
              >
                {savingPassword ? 'Updating...' : 'Save New Password'}
              </button>
            </form>
          )}
        </div>

        {/* Clear Search History & App Cache Clear */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={async () => {
              await onClearSearchHistory();
              setPrivacyNotice('Search history cleared.');
            }}
            className="py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-center gap-2 cursor-pointer"
          >
            <History className="w-4 h-4 text-zinc-500" />
            <span>Clear Search History</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearAppCache();
              setPrivacyNotice('Local product cache cleared.');
            }}
            className="py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-zinc-500" />
            <span>App Cache Clear</span>
          </button>
        </div>

        {privacyNotice && (
          <p className="text-xs font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
            <Check className="w-3.5 h-3.5" />
            {privacyNotice}
          </p>
        )}

        {/* Language Switcher (2 Languages per Country) */}
        <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <Globe className="w-4 h-4 text-zinc-800 dark:text-zinc-200" />
            <span>{t.selectLanguage}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {twoLanguages.map((langOption) => {
              const active = language === langOption.code;
              return (
                <button
                  key={langOption.code}
                  type="button"
                  onClick={() => onSelectLanguage(langOption.code)}
                  className={`p-3 rounded-xl text-start transition-all cursor-pointer ${
                    active
                      ? 'btn-amazon-yellow'
                      : 'border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <div className="text-sm font-bold">{langOption.nativeName}</div>
                  <div
                    className={`text-xs ${
                      active
                        ? 'text-[#0F1111]/80'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {langOption.name}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Theme, Rate App & Install App */}
        <div className="space-y-2.5 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <button
            type="button"
            onClick={onToggleDark}
            className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-between cursor-pointer"
          >
            <span>{isDark ? t.themeToggleLight : t.themeToggleDark}</span>
            {isDark ? (
              <Sun className="w-4 h-4 text-[#FFD814]" />
            ) : (
              <Moon className="w-4 h-4 text-zinc-700" />
            )}
          </button>

          {onOpenAppReview && (
            <button
              type="button"
              onClick={onOpenAppReview}
              className="w-full py-2.5 px-4 rounded-xl border border-[#FF9900]/40 bg-[#FFF8EB] dark:bg-zinc-950 hover:bg-[#FFEFC7] dark:hover:bg-zinc-800 text-sm font-bold text-[#0F1111] dark:text-zinc-100 flex items-center justify-between cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2">
                <Star className="w-4 h-4 fill-[#FF9900] text-[#FF9900]" />
                <span>Rate PriceHub Global</span>
              </span>
              <span className="font-mono text-xs font-bold text-[#CC0C39] dark:text-[#FFD814] tabular-nums">
                {appRatingAvg.toFixed(1)} ★ ({appRatingCount})
              </span>
            </button>
          )}

          <PWAInstallButton
            label={t.downloadApp}
            fullWidth
            onInstalled={onAppInstalled}
          />
        </div>
      </div>

      {/* Bottom Amazon Amber Log Out Button */}
      <button
        type="button"
        onClick={onLogout}
        className="btn-amazon-yellow w-full py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Log Out</span>
      </button>
    </section>
  );
};
