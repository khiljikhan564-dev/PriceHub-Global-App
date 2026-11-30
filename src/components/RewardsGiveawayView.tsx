import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Gift,
  Lock,
  Receipt,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatLocalPrice } from '../data/countries';
import type { CountryInfo, RewardsState } from '../types';
import { ClientRateLimiter, sanitizePlainText } from '../utils/security';
import { isLocalFallbackToken, tryFetchJson } from '../utils/localAuthFallback';

interface RewardsGiveawayViewProps {
  authToken: string;
  selectedCountry: CountryInfo;
  onBrowseHome: () => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

const DEFAULT_MONTHLY_DRAW = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  ).toISOString();
};

const DEFAULT_MONTH_LABEL = () =>
  new Date().toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function computeCountdown(targetIso: string): CountdownParts {
  const targetMs = new Date(targetIso).getTime();
  const diff = Math.max(0, Number.isFinite(targetMs) ? targetMs - Date.now() : 0);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds };
}

export const RewardsGiveawayView: React.FC<RewardsGiveawayViewProps> = ({
  authToken,
  selectedCountry,
  onBrowseHome,
}) => {
  const [rewards, setRewards] = useState<RewardsState>({
    tickets: 0,
    totalFreeParticipants: 1482,
    nextDrawAt: DEFAULT_MONTHLY_DRAW(),
    currentMonthLabel: DEFAULT_MONTH_LABEL(),
    monthlyPrizeTitle: 'Rs. 1,000 Shopping Voucher',
    monthlyPrizeBasePkr: 1000,
    checkedInToday: false,
    sharesToday: 0,
    maxDailyShares: 3,
    submittedOrderIds: [],
    recentWinners: [
      {
        id: 'win-1',
        name: 'Hamza K.',
        city: 'Quetta',
        prizeTitle: 'Rs. 1,000 Shopping Voucher',
        status: 'Delivered',
        monthLabel: 'Last Month Draw',
      },
      {
        id: 'win-2',
        name: 'Ayesha R.',
        city: 'Lahore',
        prizeTitle: 'Rs. 1,000 Shopping Voucher',
        status: 'Delivered',
        monthLabel: '2 Months Ago',
      },
      {
        id: 'win-3',
        name: 'Bilal M.',
        city: 'Karachi',
        prizeTitle: 'Rs. 1,000 Shopping Voucher',
        status: 'Delivered',
        monthLabel: '3 Months Ago',
      },
      {
        id: 'win-4',
        name: 'Sara T.',
        city: 'Islamabad',
        prizeTitle: 'Rs. 1,000 Shopping Voucher',
        status: 'Delivered',
        monthLabel: '4 Months Ago',
      },
    ],
    referralCode: 'PHG-000000',
    referralCount: 0,
    referralTarget: 5,
    referralFriends: [],
    referralVoucherUnlocked: false,
    referralVoucherRedeemed: false,
    referralVoucherAmountPkr: 100,
  });

  const [countdown, setCountdown] = useState<CountdownParts>(() =>
    computeCountdown(rewards.nextDrawAt)
  );
  const [loadingAction, setLoadingAction] = useState<
    'checkin' | 'share' | 'order' | 'referral' | null
  >(null);
  const [orderIdInput, setOrderIdInput] = useState('');
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | 'voucher' | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);
  const [showOfficialRules, setShowOfficialRules] = useState(false);
  const actionRateLimiterRef = useRef(new ClientRateLimiter(12, 60_000));

  useEffect(() => {
    if (isLocalFallbackToken(authToken)) return;
    let active = true;
    tryFetchJson<RewardsState>('/api/rewards/state', {
      headers: { Authorization: `Bearer ${authToken}` },
      cache: 'no-store',
    })
      .then((result) => {
        if (!active || result.status !== 'ok' || !result.ok || !result.data) return;
        setRewards(result.data);
        setCountdown(computeCountdown(result.data.nextDrawAt));
      })
      .catch(() => {
        // Keep clean initial state on transient slow-network failure
      });
    return () => {
      active = false;
    };
  }, [authToken]);

  useEffect(() => {
    setCountdown(computeCountdown(rewards.nextDrawAt));
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(rewards.nextDrawAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rewards.nextDrawAt]);

  const localizedMonthlyPrizeLabel = useMemo(() => {
    if (selectedCountry.currency === 'PKR') {
      return 'Rs. 1,000 Shopping Voucher';
    }
    const usdEquiv = rewards.monthlyPrizeBasePkr / 278.5;
    const localAmount = usdEquiv * selectedCountry.rateFromUSD;
    const formatted = formatLocalPrice(
      localAmount,
      selectedCountry.currency,
      selectedCountry.currencySymbol
    );
    return `${formatted} Shopping Voucher`;
  }, [selectedCountry, rewards.monthlyPrizeBasePkr]);

  const localizedReferralVoucherLabel = useMemo(() => {
    if (selectedCountry.currency === 'PKR') {
      return 'Rs. 100 Shopping Voucher';
    }
    const usdEquiv = rewards.referralVoucherAmountPkr / 278.5;
    const localAmount = usdEquiv * selectedCountry.rateFromUSD;
    const formatted = formatLocalPrice(
      localAmount,
      selectedCountry.currency,
      selectedCountry.currencySymbol
    );
    return `${formatted} (Rs. 100) Shopping Voucher`;
  }, [selectedCountry, rewards.referralVoucherAmountPkr]);

  const referralShareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?ref=${encodeURIComponent(rewards.referralCode)}`;
  }, [rewards.referralCode]);

  const copyValue = async (value: string, kind: 'code' | 'link' | 'voucher') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleShareReferral = async () => {
    const text = `Join me on PriceHub Global to compare real-time prices across local & global stores! Use my invite code ${rewards.referralCode} or join via ${referralShareUrl}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'Join PriceHub Global',
          text,
          url: referralShareUrl,
        });
      } else {
        await copyValue(referralShareUrl, 'link');
      }
    } catch {
      // User canceled native share dialog
    }
  };

  const handleApplyFriendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePlainText(friendCodeInput, 24).toUpperCase();
    if (!cleaned || loadingAction) return;
    const rate = actionRateLimiterRef.current.checkAndRecord();
    if (!rate.allowed) {
      setFeedback({
        type: 'err',
        msg: `Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }

    setLoadingAction('referral');
    setFeedback(null);
    try {
      const result = await tryFetchJson<{
        error?: string;
        rewards?: RewardsState;
      }>('/api/rewards/referral/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ referralCode: cleaned }),
      });
      if (result.status === 'unavailable') {
        setFeedback({
          type: 'err',
          msg: 'Live rewards sync requires the backend server.',
        });
        return;
      }
      const payload = result.data;
      if (payload.rewards) {
        setRewards(payload.rewards);
      }
      if (!result.ok) {
        setFeedback({
          type: 'err',
          msg: payload.error || 'Unable to apply referral code.',
        });
      } else {
        setFriendCodeInput('');
        setFeedback({
          type: 'ok',
          msg: 'Friend referral code applied! Your friend is now 1 step closer to their Rs. 100 Shopping Voucher.',
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        msg: 'Network error while applying referral code.',
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDailyCheckIn = async () => {
    if (loadingAction || rewards.checkedInToday) return;
    const rate = actionRateLimiterRef.current.checkAndRecord();
    if (!rate.allowed) {
      setFeedback({
        type: 'err',
        msg: `Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }
    setLoadingAction('checkin');
    setFeedback(null);
    try {
      const result = await tryFetchJson<{
        error?: string;
        rewards?: RewardsState;
      }>('/api/rewards/checkin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (result.status === 'unavailable') {
        setRewards((prev) => ({
          ...prev,
          checkedInToday: true,
          tickets: prev.tickets + 1,
          totalFreeParticipants: prev.totalFreeParticipants + 1,
        }));
        setFeedback({
          type: 'ok',
          msg: '+1 Free Monthly Ticket added for today’s check-in!',
        });
        return;
      }
      const payload = result.data;
      if (payload.rewards) {
        setRewards(payload.rewards);
      }
      if (!result.ok) {
        setFeedback({
          type: 'err',
          msg: payload.error || 'Unable to claim daily check-in.',
        });
      } else {
        setFeedback({
          type: 'ok',
          msg: '+1 Free Monthly Ticket added for today’s check-in!',
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        msg: 'Network error while claiming free check-in ticket.',
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleShareDeal = async () => {
    if (loadingAction || rewards.sharesToday >= rewards.maxDailyShares) return;
    const rate = actionRateLimiterRef.current.checkAndRecord();
    if (!rate.allowed) {
      setFeedback({
        type: 'err',
        msg: `Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }
    setLoadingAction('share');
    setFeedback(null);

    const shareUrl = referralShareUrl || window.location.origin;
    const shareText =
      'Compare live local & global store prices on PriceHub Global and enter the 100% free monthly Rs. 1,000 Shopping Voucher giveaway!';
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: 'PriceHub Global',
          text: shareText,
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      }
    } catch {
      // User dismissed share or clipboard unavailable
    }

    try {
      const result = await tryFetchJson<{
        error?: string;
        rewards?: RewardsState;
      }>('/api/rewards/share', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
      });
      if (result.status === 'unavailable') {
        setRewards((prev) => ({
          ...prev,
          sharesToday: prev.sharesToday + 1,
          tickets: prev.tickets + 2,
          totalFreeParticipants: prev.totalFreeParticipants + 2,
        }));
        setFeedback({
          type: 'ok',
          msg: '+2 Free Monthly Tickets earned! Link copied/shared.',
        });
        return;
      }
      const payload = result.data;
      if (payload.rewards) {
        setRewards(payload.rewards);
      }
      if (!result.ok) {
        setFeedback({
          type: 'err',
          msg: payload.error || 'Daily share limit reached.',
        });
      } else {
        setFeedback({
          type: 'ok',
          msg: '+2 Free Monthly Tickets earned! Link copied/shared.',
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        msg: 'Network error while recording free share ticket.',
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSubmitOrderId = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePlainText(orderIdInput, 48).toUpperCase();
    if (!cleaned || loadingAction) return;
    const rate = actionRateLimiterRef.current.checkAndRecord();
    if (!rate.allowed) {
      setFeedback({
        type: 'err',
        msg: `Please wait ${rate.retryAfterSec}s before trying again.`,
      });
      return;
    }
    setLoadingAction('order');
    setFeedback(null);

    try {
      const result = await tryFetchJson<{
        error?: string;
        rewards?: RewardsState;
      }>('/api/rewards/submit-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ orderId: cleaned }),
      });
      if (result.status === 'unavailable') {
        setOrderIdInput('');
        setRewards((prev) => ({
          ...prev,
          tickets: prev.tickets + 3,
          totalFreeParticipants: prev.totalFreeParticipants + 3,
          submittedOrderIds: [...prev.submittedOrderIds, cleaned],
        }));
        setFeedback({
          type: 'ok',
          msg: '+3 Free Bonus Monthly Tickets added for your store Order ID!',
        });
        return;
      }
      const payload = result.data;
      if (payload.rewards) {
        setRewards(payload.rewards);
      }
      if (!result.ok) {
        setFeedback({
          type: 'err',
          msg: payload.error || 'Could not verify Order ID.',
        });
      } else {
        setOrderIdInput('');
        setFeedback({
          type: 'ok',
          msg: '+3 Free Bonus Monthly Tickets added for your store Order ID!',
        });
      }
    } catch {
      setFeedback({
        type: 'err',
        msg: 'Network error while submitting Order ID.',
      });
    } finally {
      setLoadingAction(null);
    }
  };

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const cappedReferralCount = Math.min(rewards.referralTarget, rewards.referralCount);
  const referralProgressPct = Math.min(
    100,
    Math.round((cappedReferralCount / Math.max(1, rewards.referralTarget)) * 100)
  );
  const remainingFriends = Math.max(0, rewards.referralTarget - rewards.referralCount);

  return (
    <section className="max-w-4xl mx-auto space-y-5 pb-6">
      {/* Header Row with Prominent Official Rules Button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-[#DC4B57] dark:text-rose-400 shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
              Rewards &amp; Monthly Giveaway
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              100% Free Entry • Zero Fee • Sponsored by Price Hub Global
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowOfficialRules(true)}
          className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
        >
          <FileText className="w-4 h-4 text-[#DC4B57] dark:text-rose-400" />
          <span>Official Rules</span>
        </button>
      </div>

      {/* Hero Monthly Prize Card & Live Monthly Countdown Timer */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>100% FREE MONTHLY ENTRY • 0 FEE</span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white">
              Win a {localizedMonthlyPrizeLabel}
            </h2>
            {selectedCountry.currency !== 'PKR' && (
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Equivalent to Rs. 1,000 Shopping Voucher (local currency prize value)
              </p>
            )}
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 max-w-xl">
              Every month one verified member wins a Rs. 1,000 Shopping Voucher redeemable across supported partner stores. Entries automatically reset at the start of every month!
            </p>
          </div>

          {/* User Free Monthly Ticket Balance Box */}
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 p-4 min-w-[200px] text-center shrink-0">
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93B47] dark:text-rose-300">
              <Ticket className="w-3.5 h-3.5" />
              <span>Your Monthly Tickets</span>
            </div>
            <div className="mt-1 font-mono text-3xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {rewards.tickets}
            </div>
            <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              {rewards.tickets > 0
                ? `Entered in ${rewards.currentMonthLabel} draw`
                : `Claim free tickets for ${rewards.currentMonthLabel}`}
            </div>
          </div>
        </div>

        {/* Live Monthly Countdown & Total Free Participants Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
          <div className="rounded-xl bg-stone-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-[#DC4B57] dark:text-rose-400 shrink-0" />
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Monthly Draw Countdown
                </div>
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Auto-resets 1st of every month
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 font-mono text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
              <span className="px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {countdown.days}d
              </span>
              <span>:</span>
              <span className="px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {pad2(countdown.hours)}h
              </span>
              <span>:</span>
              <span className="px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                {pad2(countdown.minutes)}m
              </span>
              <span>:</span>
              <span className="px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[#DC4B57] dark:text-rose-400">
                {pad2(countdown.seconds)}s
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-stone-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  Total Free Participants
                </div>
                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Active verified entries this month
                </div>
              </div>
            </div>
            <div className="font-mono text-xl font-extrabold text-zinc-900 dark:text-white tabular-nums">
              {rewards.totalFreeParticipants.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* DEDICATED REFERRAL PROGRAM: Invite 5 Friends & Get Rs. 100 Shopping Voucher */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs font-bold">
              <UserPlus className="w-3.5 h-3.5" />
              <span>REFERRAL PROGRAM</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
              Invite 5 Friends &amp; Get a Rs. 100 Shopping Voucher
            </h2>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
              Share your personal referral link or code. When 5 friends join Price Hub Global, your{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {localizedReferralVoucherLabel}
              </strong>{' '}
              unlocks automatically!
            </p>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 px-4 py-3 text-center shrink-0">
            <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Progress
            </div>
            <div className="font-mono text-2xl font-extrabold text-zinc-950 dark:text-white tabular-nums">
              {cappedReferralCount} / {rewards.referralTarget}
            </div>
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              {rewards.referralVoucherUnlocked ? 'Voucher Unlocked!' : 'Friends Joined'}
            </div>
          </div>
        </div>

        {/* Progress Bar + 5 Friend Slots */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            <span>{cappedReferralCount} / 5 Friends Joined</span>
            <span>
              {rewards.referralVoucherUnlocked
                ? 'Goal completed — Rs. 100 Shopping Voucher unlocked!'
                : `${remainingFriends} more friend${remainingFriends === 1 ? '' : 's'} needed`}
            </span>
          </div>
          <div className="w-full h-3 rounded-full bg-stone-100 dark:bg-zinc-800 overflow-hidden border border-zinc-200/80 dark:border-zinc-700">
            <div
              className="h-full bg-[#DC4B57] transition-all duration-300 rounded-full"
              style={{ width: `${referralProgressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-5 gap-2 pt-1">
            {[0, 1, 2, 3, 4].map((slotIdx) => {
              const joined = slotIdx < rewards.referralCount;
              const friend = rewards.referralFriends[slotIdx];
              return (
                <div
                  key={slotIdx}
                  className={`rounded-xl border p-2 text-center ${
                    joined
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-zinc-400 dark:text-zinc-500'
                  }`}
                >
                  <div className="flex items-center justify-center mb-1">
                    {joined ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Users className="w-4 h-4" />
                    )}
                  </div>
                  <div className="text-[10px] font-bold truncate">
                    {joined ? friend?.label || `Friend ${slotIdx + 1}` : `Friend ${slotIdx + 1}`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Unlocked Voucher Banner OR Locked Preview */}
        {rewards.referralVoucherUnlocked ? (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4" />
                <span>Rs. 100 Shopping Voucher Unlocked!</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-base font-extrabold text-zinc-950 dark:text-white tracking-wider bg-white dark:bg-zinc-900 px-3 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                  {rewards.referralVoucherCode || 'PHG100-UNLOCKED'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyValue(
                      rewards.referralVoucherCode || 'PHG100-UNLOCKED',
                      'voucher'
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-zinc-900 text-xs font-semibold text-emerald-800 dark:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedType === 'voucher' ? 'Copied' : 'Copy Voucher'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onBrowseHome}
              className="px-4 py-2.5 rounded-xl bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Shop &amp; Redeem Now</span>
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
              <Lock className="w-4 h-4 text-zinc-400 shrink-0" />
              <span>
                <strong>Rs. 100 Shopping Voucher:</strong> Automatically unlocks in your account when all 5 friends join.
              </span>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
              {cappedReferralCount}/5
            </span>
          </div>
        )}

        {/* Unique Shareable Code & Invite Link Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Your Unique Referral Code
              </div>
              <div className="font-mono text-sm sm:text-base font-extrabold text-zinc-900 dark:text-zinc-100 truncate">
                {rewards.referralCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => copyValue(rewards.referralCode, 'code')}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedType === 'code' ? 'Copied!' : 'Copy Code'}</span>
            </button>
          </div>

          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Your Shareable Invite Link
              </div>
              <div className="text-xs font-mono text-zinc-700 dark:text-zinc-300 truncate">
                {referralShareUrl}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => copyValue(referralShareUrl, 'link')}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedType === 'link' ? 'Copied!' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleShareReferral}
                className="px-3 py-1.5 rounded-lg bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Invite</span>
              </button>
            </div>
          </div>
        </div>

        {/* Shopping-Only Voucher Rule Notice */}
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <ShoppingBag className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
          <span>
            <strong>Shopping-Only Voucher Policy:</strong> This Rs. 100 Shopping Voucher can{' '}
            <strong>ONLY be redeemed toward shopping purchases through Price Hub Global</strong>. It cannot be withdrawn, transferred, or redeemed as cash.
          </span>
        </div>

        {/* Optional: Enter Friend's Referral Code (if not already applied) */}
        {!rewards.referredByCode ? (
          <form
            onSubmit={handleApplyFriendCode}
            className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <label
              htmlFor="friend-ref-code"
              className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 whitespace-nowrap"
            >
              Invited by a friend?
            </label>
            <input
              id="friend-ref-code"
              type="text"
              value={friendCodeInput}
              onChange={(e) => setFriendCodeInput(e.target.value)}
              placeholder="Enter friend's code (e.g. PHG-A1B2C3)"
              className="flex-1 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={!friendCodeInput.trim() || loadingAction === 'referral'}
              className="h-9 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
            >
              {loadingAction === 'referral' ? 'Applying...' : 'Apply Code'}
            </button>
          </form>
        ) : (
          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Joined using friend’s referral code: {rewards.referredByCode}</span>
          </div>
        )}
      </div>

      {/* Earn Free Monthly Reward Tickets (3 Zero-Fee Methods) */}
      <div className="space-y-3">
        <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>Ways to Earn Free Monthly Draw Tickets (0 Fee)</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Method 1: Daily Free Check-in */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                  +1 Free Ticket / Day
                </span>
                <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-1.5">
                  <CalendarCheck className="w-4 h-4 text-[#DC4B57] dark:text-rose-400" />
                  <span>Daily Free Check-In</span>
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Open PriceHub Global once a day and tap below to collect a free monthly giveaway ticket.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={rewards.checkedInToday || loadingAction === 'checkin'}
              onClick={handleDailyCheckIn}
              className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                rewards.checkedInToday
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900 cursor-default'
                  : 'bg-[#DC4B57] hover:bg-[#C93B47] text-white cursor-pointer'
              }`}
            >
              {rewards.checkedInToday ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Checked In Today (+1 Claimed)</span>
                </>
              ) : (
                <>
                  <Ticket className="w-4 h-4" />
                  <span>
                    {loadingAction === 'checkin'
                      ? 'Claiming...'
                      : 'Claim Free Daily Ticket'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Method 2: Share Deals */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">
                +2 Free Tickets ({rewards.sharesToday}/{rewards.maxDailyShares} today)
              </span>
              <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-1.5">
                <Share2 className="w-4 h-4 text-[#DC4B57] dark:text-rose-400" />
                <span>Share Deals with Friends</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Share PriceHub Global price comparison deals with friends or family to earn free bonus monthly tickets.
              </p>
            </div>

            <button
              type="button"
              disabled={
                rewards.sharesToday >= rewards.maxDailyShares ||
                loadingAction === 'share'
              }
              onClick={handleShareDeal}
              className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>
                {loadingAction === 'share'
                  ? 'Sharing...'
                  : rewards.sharesToday >= rewards.maxDailyShares
                    ? 'Daily Share Limit Reached'
                    : 'Share Deals (+2 Free Tickets)'}
              </span>
            </button>
          </div>
        </div>

        {/* Method 3: Optional Store Order ID Free Entry */}
        <form
          onSubmit={handleSubmitOrderId}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 mb-1">
                Optional • +3 Free Bonus Tickets
              </span>
              <h3 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-[#DC4B57] dark:text-rose-400" />
                <span>Submit Store Order ID (Optional — No Purchase Required)</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Visited a store through PriceHub Global and placed an order? Enter your store Order ID optionally for +3 bonus tickets, or use the 100% free methods above.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              placeholder="Enter Order ID (e.g. #PHG-48291 or store ref)"
              aria-label="Store Order ID"
              className="flex-1 h-10 px-3.5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-500"
            />
            <button
              type="submit"
              disabled={!orderIdInput.trim() || loadingAction === 'order'}
              className="h-10 px-5 rounded-xl bg-[#DC4B57] hover:bg-[#C93B47] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingAction === 'order' ? 'Submitting...' : 'Add Bonus Tickets'}
            </button>
          </div>
        </form>
      </div>

      {/* Verified Monthly Winners Section */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <span>Recent Verified Monthly Winners</span>
          </h2>
          <button
            type="button"
            onClick={onBrowseHome}
            className="text-xs font-semibold text-[#DC4B57] dark:text-rose-400 hover:underline cursor-pointer"
          >
            Browse Live Deals
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {rewards.recentWinners.map((winner) => (
            <div
              key={winner.id}
              className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                  {winner.name} - {winner.city}{' '}
                  <span className="text-emerald-700 dark:text-emerald-400">
                    | {winner.status}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {winner.prizeTitle} • {winner.monthLabel}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Verified</span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Mandatory Play Store Policy Compliance Disclaimer Footer */}
      <footer className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-stone-100/80 dark:bg-zinc-900/70 p-4 text-center space-y-2">
        <p className="text-[11px] sm:text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-3xl mx-auto">
          No purchase or payment of any kind is required to enter or win. Void where prohibited. This promotional giveaway is sponsored solely by Price Hub Global and is in no way sponsored, endorsed, administered by, or associated with Google or Google Play.
        </p>
        <button
          type="button"
          onClick={() => setShowOfficialRules(true)}
          className="text-xs font-semibold text-[#DC4B57] dark:text-rose-400 hover:underline cursor-pointer"
        >
          Read Full Official Monthly Giveaway Rules
        </button>
      </footer>

      {/* Official Monthly Giveaway Rules Modal */}
      {showOfficialRules && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="official-rules-title"
        >
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-3">
              <div>
                <h3
                  id="official-rules-title"
                  className="font-display text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50"
                >
                  Official Monthly Giveaway &amp; Referral Rules
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Price Hub Global Promotional Sweepstakes
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOfficialRules(false)}
                aria-label="Close official rules"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              <div>
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100">
                  1. No Purchase Necessary (100% Free Entry)
                </h4>
                <p>
                  No purchase, payment, or fee of any kind (0 fee) is required to enter or win. Purchasing products through partner stores does not increase your legal eligibility—anyone may enter completely free via Daily Check-In (+1 ticket/day) or Share Deals (+2 tickets).
                </p>
              </div>

              <div>
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100">
                  2. Monthly Prize &amp; Auto-Reset Schedule
                </h4>
                <p>
                  One (1) winner is selected at random at the end of every calendar month (00:00 UTC on the 1st of the following month) to receive a <strong>Rs. 1,000 Shopping Voucher</strong> (or equivalent local currency value). Monthly tickets reset automatically at the start of each new month.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100">
                  3. Referral Rs. 100 Shopping Voucher Terms
                </h4>
                <p>
                  Users who invite 5 verified friends automatically unlock a <strong>Rs. 100 Shopping Voucher</strong>. This Rs. 100 voucher can only be redeemed toward shopping purchases made through Price Hub Global and cannot be withdrawn or exchanged for cash.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100">
                  4. Eligibility &amp; Sponsor Non-Affiliation
                </h4>
                <p>
                  Open to registered Price Hub Global users aged 18 or older where permitted by law. Void where prohibited. This promotional giveaway is sponsored solely by <strong>Price Hub Global</strong> and is in no way sponsored, endorsed, administered by, or associated with Google or Google Play.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowOfficialRules(false)}
              className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Close Rules
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
