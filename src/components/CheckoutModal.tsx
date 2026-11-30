import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Info,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import { formatLocalPrice } from '../data/countries';
import type {
  CartItem,
  CountryInfo,
  OrderRecord,
  PaymentMethod,
  ProductResult,
  UserProfile,
} from '../types';
import { getDialCodeForCountry } from '../utils/geoDetect';
import {
  formatPlatformFee,
  getPaymentRuleForStores,
} from '../utils/paymentRules';
import { isLocalFallbackToken, tryFetchJson } from '../utils/localAuthFallback';

interface CheckoutModalProps {
  product: ProductResult | null;
  initialStoreIndex?: number;
  initialQuantity?: number;
  cartItems?: CartItem[];
  selectedCountry: CountryInfo;
  userProfile?: UserProfile;
  authToken: string;
  onClose: () => void;
  onOrderConfirmed: (order: OrderRecord, updatedOrders: OrderRecord[]) => void;
  onClearCart?: () => void;
  onViewOrders: () => void;
}

const ALL_PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  sublabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'cod',
    label: 'Cash on Delivery (COD)',
    sublabel: 'Pay cash when product arrives',
    icon: Banknote,
  },
  {
    id: 'pay_after_delivery',
    label: 'Pay After Delivery / Inspection',
    sublabel: 'Verify parcel upon delivery before paying',
    icon: ShieldCheck,
  },
  {
    id: 'card',
    label: 'Credit / Debit Card',
    sublabel: 'Visa, Mastercard, or UnionPay',
    icon: CreditCard,
  },
  {
    id: 'bank_transfer',
    label: 'Bank Transfer / Wire',
    sublabel: 'Direct local or international bank transfer',
    icon: Building2,
  },
  {
    id: 'wallet',
    label: 'Escrow / Digital Wallet',
    sublabel: 'Buyer protection, mobile wallet, Apple/Google Pay',
    icon: Wallet,
  },
];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  product,
  initialStoreIndex = 0,
  initialQuantity = 1,
  cartItems,
  selectedCountry,
  userProfile,
  authToken,
  onClose,
  onOrderConfirmed,
  onClearCart,
  onViewOrders,
}) => {
  const isCartCheckout = !product && Boolean(cartItems && cartItems.length > 0);
  const isOpen = Boolean(product) || isCartCheckout;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedOfferIndex, setSelectedOfferIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [fullName, setFullName] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(
    null
  );

  useEffect(() => {
    if (isOpen) {
      setStep(isCartCheckout ? 2 : 1);
      setSelectedOfferIndex(initialStoreIndex);
      setQuantity(Math.max(1, initialQuantity));
      setFullName((prev) => prev || userProfile?.fullName || '');
      setPhoneCountryCode(
        userProfile?.phoneCountryCode ||
          getDialCodeForCountry(selectedCountry.code)
      );
      setPhoneNumber((prev) => prev || userProfile?.phoneNumber || '');
      setStreetAddress((prev) => prev || userProfile?.deliveryAddress || '');
      setError(null);
      setConfirmedOrder(null);
    }
  }, [
    isOpen,
    isCartCheckout,
    product,
    initialStoreIndex,
    initialQuantity,
    selectedCountry.code,
    userProfile,
  ]);

  const activeOffer = useMemo(() => {
    if (!product || product.offers.length === 0) return null;
    return product.offers[selectedOfferIndex] ?? product.offers[0];
  }, [product, selectedOfferIndex]);

  const cartSummary = useMemo(() => {
    if (!isCartCheckout || !cartItems) return null;
    let totalQty = 0;
    let subtotal = 0;
    const storeNames = new Set<string>();
    for (const item of cartItems) {
      const offer = item.product.offers[item.storeIndex] ?? item.product.offers[0];
      if (!offer) continue;
      totalQty += item.quantity;
      subtotal += offer.price * item.quantity;
      storeNames.add(offer.storeName);
    }
    const leadItem = cartItems[0];
    return {
      totalQty,
      subtotal,
      leadTitle:
        cartItems.length > 1
          ? `${leadItem.product.title} (+${cartItems.length - 1} more)`
          : leadItem.product.title,
      leadImage: leadItem.product.imageUrl,
      storeNames: Array.from(storeNames),
      storeLabel: Array.from(storeNames).slice(0, 2).join(', '),
    };
  }, [isCartCheckout, cartItems]);

  const activeStoreNames = useMemo(() => {
    if (isCartCheckout && cartSummary) return cartSummary.storeNames;
    if (activeOffer) return [activeOffer.storeName];
    return [];
  }, [isCartCheckout, cartSummary, activeOffer]);

  const storePaymentRule = useMemo(
    () => getPaymentRuleForStores(activeStoreNames),
    [activeStoreNames]
  );

  // Enforce dynamic store payment rules whenever store selection changes
  useEffect(() => {
    if (!storePaymentRule.allowedMethods.includes(paymentMethod)) {
      setPaymentMethod(storePaymentRule.defaultMethod);
    }
  }, [storePaymentRule, paymentMethod]);

  useEffect(() => {
    setPaymentMethod(storePaymentRule.defaultMethod);
  }, [selectedOfferIndex, isCartCheckout, storePaymentRule.defaultMethod]);

  if (!isOpen || (!activeOffer && !cartSummary)) return null;

  const subtotal = isCartCheckout
    ? cartSummary!.subtotal
    : activeOffer!.price * quantity;
  const orderQuantity = isCartCheckout ? cartSummary!.totalQty : quantity;
  const freeThreshold = 100 * selectedCountry.rateFromUSD;
  const shippingFee =
    subtotal >= freeThreshold ? 0 : 4.99 * selectedCountry.rateFromUSD;
  const { amount: platformFee, formatted: formattedPlatformFee } =
    formatPlatformFee(selectedCountry);
  const total = subtotal + shippingFee + platformFee;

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

  const visiblePaymentOptions = ALL_PAYMENT_OPTIONS.filter((opt) =>
    storePaymentRule.allowedMethods.includes(opt.id)
  );

  const handleNextToPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      !fullName.trim() ||
      !phoneNumber.trim() ||
      !streetAddress.trim() ||
      !city.trim() ||
      !postalCode.trim()
    ) {
      setError('Please fill in all required shipping and delivery fields.');
      return;
    }
    setStep(3);
  };

  const handleConfirmOrder = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const orderTitle = isCartCheckout
        ? cartSummary!.leadTitle
        : product!.title;
      const orderImage = isCartCheckout
        ? cartSummary!.leadImage
        : product!.imageUrl;
      const orderStore = isCartCheckout
        ? cartSummary!.storeLabel
        : activeOffer!.storeName;
      const unitPrice = isCartCheckout
        ? subtotal / Math.max(1, orderQuantity)
        : activeOffer!.price;
      const formattedUnitPrice = isCartCheckout
        ? formattedSubtotal
        : activeOffer!.formattedPrice;

      const orderPayload = {
        productTitle: orderTitle,
        productImageUrl: orderImage,
        storeName: orderStore,
        unitPrice,
        formattedUnitPrice,
        quantity: orderQuantity,
        subtotal,
        shippingFee,
        platformFee,
        total,
        formattedSubtotal,
        formattedShipping,
        formattedPlatformFee,
        formattedTotal,
        currency: selectedCountry.currency,
        shipping: {
          fullName: fullName.trim(),
          phoneCountryCode: phoneCountryCode.trim(),
          phoneNumber: phoneNumber.trim(),
          streetAddress: streetAddress.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
        },
        paymentMethod,
      };

      const buildLocalOrder = (): OrderRecord => ({
        id: `ORD-${Date.now().toString(36).toUpperCase()}`,
        createdAt: new Date().toISOString(),
        status: 'Confirmed',
        ...orderPayload,
      });

      let confirmed: OrderRecord;
      let nextOrdersList: OrderRecord[];
      if (isLocalFallbackToken(authToken)) {
        confirmed = buildLocalOrder();
        nextOrdersList = [confirmed];
      } else {
        const result = await tryFetchJson<{
          error?: string;
          order?: OrderRecord;
          orders?: OrderRecord[];
        }>('/api/user/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(orderPayload),
        });
        if (result.status === 'unavailable') {
          confirmed = buildLocalOrder();
          nextOrdersList = [confirmed];
        } else {
          if (!result.ok || !result.data.order) {
            throw new Error(result.data?.error || 'Could not confirm your order.');
          }
          confirmed = result.data.order;
          nextOrdersList = result.data.orders ?? [confirmed];
        }
      }

      if (isCartCheckout && onClearCart) {
        onClearCart();
      }
      setConfirmedOrder(confirmed);
      onOrderConfirmed(confirmed, nextOrdersList);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to place order right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div className="w-full max-w-xl rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl overflow-hidden my-auto">
        <div className="bg-[#131921] text-white px-5 py-4 border-b border-[#232F3E] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              {confirmedOrder ? 'Order Confirmed' : 'Express Checkout'}
            </h2>
            {!confirmedOrder && (
              <p className="text-xs text-zinc-300">
                Step {step} of 3 ·{' '}
                {step === 1
                  ? 'Store & Quantity'
                  : step === 2
                    ? 'Shipping & Delivery'
                    : 'Payment & Review'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-[#232F3E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!confirmedOrder && (
          <div className="px-5 pt-3 grid grid-cols-3 gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-1.5 rounded-full transition-colors ${
                  s <= step
                    ? 'bar-amazon-orange'
                    : 'bg-zinc-200 dark:bg-zinc-800'
                }`}
              />
            ))}
          </div>
        )}

        <div className="p-5 max-h-[78vh] overflow-y-auto space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {confirmedOrder ? (
            <div className="py-4 text-center space-y-4">
              <div className="badge-amazon-amber w-14 h-14 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-[#0F1111]" />
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Order Placed Successfully
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-zinc-950 dark:text-white">
                  {confirmedOrder.id}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-4 text-start text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Product</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-end line-clamp-1 max-w-[260px]">
                    {confirmedOrder.productTitle}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Store</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {confirmedOrder.storeName} × {confirmedOrder.quantity}
                  </span>
                </div>
                {confirmedOrder.formattedPlatformFee && (
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Platform Service Fee
                    </span>
                    <span className="font-mono text-zinc-700 dark:text-zinc-300">
                      {confirmedOrder.formattedPlatformFee}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Deliver to</span>
                  <span className="text-zinc-800 dark:text-zinc-200 text-end">
                    {confirmedOrder.shipping.fullName}, {confirmedOrder.shipping.city}
                  </span>
                </div>
                <div className="flex justify-between gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-2">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    Total
                  </span>
                  <span className="font-mono font-bold text-zinc-950 dark:text-white">
                    {confirmedOrder.formattedTotal}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewOrders();
                  }}
                  className="btn-amazon-orange flex-1 py-2.5 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer"
                >
                  Track in My Orders
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-100 transition-colors cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          ) : step === 1 && product && activeOffer ? (
            <>
              <div className="flex gap-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5">
                <div className="w-20 h-20 rounded-lg bg-white border border-zinc-200 dark:border-zinc-800 p-1.5 shrink-0 flex items-center justify-center">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <ShoppingBag className="w-7 h-7 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2">
                    {product.title}
                  </h3>
                  <p className="font-mono text-base font-bold text-zinc-950 dark:text-white">
                    {activeOffer.formattedPrice}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Select Store to Order From
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {product.offers.map((offer, idx) => {
                    const selected = idx === selectedOfferIndex;
                    return (
                      <button
                        key={`${offer.storeName}-${idx}`}
                        type="button"
                        onClick={() => setSelectedOfferIndex(idx)}
                        className={`px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-start transition-all cursor-pointer ${
                          selected
                            ? 'btn-amazon-yellow'
                            : 'border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="bg-[#232F3E] text-white w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold shrink-0">
                            {offer.storeShortCode}
                          </span>
                          <span
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              selected
                                ? 'text-[#0F1111]'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {offer.storeName}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-xs sm:text-sm font-bold shrink-0 ${
                            selected
                              ? 'text-[#0F1111]'
                              : 'text-zinc-950 dark:text-white'
                          }`}
                        >
                          {offer.formattedPrice}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5">
                <span className="text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Quantity
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                    className="w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Subtotal
                  </p>
                  <p className="font-mono text-lg font-bold text-zinc-950 dark:text-white">
                    {formattedSubtotal}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-amazon-orange px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer"
                >
                  Continue to Shipping
                </button>
              </div>
            </>
          ) : step === 2 ? (
            <form onSubmit={handleNextToPayment} className="space-y-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                <span className="flex items-center gap-2">
                  <Truck className="w-4 h-4" />
                  <span>Shipping &amp; Delivery Details</span>
                </span>
                <span className="font-mono text-zinc-700 dark:text-zinc-300">
                  {formattedSubtotal}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter recipient full name"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:border-zinc-800"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Mobile Phone Number *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                    aria-label="Country code"
                    className="w-20 h-10 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 font-mono text-sm text-center focus:outline-none focus:border-zinc-800"
                  />
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="300 1234567"
                    className="flex-1 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:border-zinc-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Complete Delivery Address *
                </label>
                <input
                  type="text"
                  required
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  placeholder="House/Flat #, Street, Sector / Area"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:border-zinc-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Postal / ZIP Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="Postal code"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm focus:outline-none focus:border-zinc-800"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                {!isCartCheckout ? (
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Back
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Back to Cart
                  </button>
                )}
                <button
                  type="submit"
                  className="btn-amazon-orange px-5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer"
                >
                  Continue to Payment
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Dynamic Store-Specific Payment Policy Notice */}
              <div className="rounded-xl border border-[#FF9900]/45 bg-[#FFF8EB] dark:bg-amber-950/20 text-[#0F1111] dark:text-amber-100 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#FF9900]" />
                <div>
                  <p className="font-bold">{storePaymentRule.badgeLabel}</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    {storePaymentRule.ruleNotice}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Select Payment Method
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visiblePaymentOptions.map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`p-3 rounded-xl text-start transition-all cursor-pointer ${
                          active
                            ? 'btn-amazon-yellow'
                            : 'border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active
                                ? 'text-[#0F1111]'
                                : 'text-zinc-500'
                            }`}
                          />
                          <span
                            className={`text-xs font-semibold ${
                              active
                                ? 'text-[#0F1111]'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {opt.label}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-[11px] ${
                            active
                              ? 'text-[#0F1111]/80'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {opt.sublabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Transparent Order Cost Summary including 10 PKR Platform Service Fee */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Subtotal ({orderQuantity}{' '}
                    {orderQuantity === 1 ? 'item' : 'items'})
                  </span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formattedSubtotal}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    Shipping Fee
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
                <div className="flex justify-between border-t border-zinc-200 dark:border-zinc-800 pt-2 text-sm">
                  <span className="font-bold text-zinc-900 dark:text-zinc-50">
                    Total
                  </span>
                  <span className="font-mono font-bold text-zinc-950 dark:text-white">
                    {formattedTotal}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs sm:text-sm font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmOrder}
                  className="btn-amazon-orange flex-1 py-2.5 px-5 rounded-xl text-sm font-bold transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting ? 'Confirming Order...' : 'Confirm Order'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
