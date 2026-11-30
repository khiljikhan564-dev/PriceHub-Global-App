import React, { useEffect, useState } from 'react';
import { PriceHubLogo } from './Logo';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, 950);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, 1200);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gradient-to-br from-zinc-950 via-red-950 to-zinc-950 text-white px-6 transition-opacity duration-250 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="Loading PriceHub Global"
    >
      <div className="flex flex-col items-center text-center max-w-sm">
        <div className="w-24 h-24 rounded-3xl bg-white/10 border border-white/15 shadow-2xl flex items-center justify-center mb-5 motion-safe:animate-[pulse_1.2s_ease-in-out_infinite]">
          <PriceHubLogo className="w-20 h-20 drop-shadow-lg" />
        </div>

        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white">
          PriceHub{' '}
          <span className="bg-gradient-to-r from-red-400 via-rose-300 to-amber-300 bg-clip-text text-transparent">
            Global
          </span>
        </h1>

        <p className="mt-2.5 text-sm font-medium text-rose-100/85 text-balance">
          Global Price Comparison &amp; Direct Sourcing
        </p>

        <div className="mt-7 w-40 h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-red-500 via-rose-400 to-amber-400 rounded-full transition-all duration-1000 ease-out"
            style={{ width: fadingOut ? '100%' : '82%' }}
          />
        </div>
      </div>
    </div>
  );
};
