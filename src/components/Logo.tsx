import React, { useId } from 'react';

interface LogoProps {
  className?: string;
}

export const PriceHubLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  const crimsonGradId = `phg-crimson-${uid}`;
  const rimGlossId = `phg-rim-${uid}`;

  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={crimsonGradId}
          x1="24"
          y1="16"
          x2="488"
          y2="496"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="52%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient
          id={rimGlossId}
          x1="64"
          y1="32"
          x2="448"
          y2="480"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      {/* Modern Rounded-Square Crimson Gradient Background */}
      <rect
        x="16"
        y="16"
        width="480"
        height="480"
        rx="108"
        fill={`url(#${crimsonGradId})`}
      />
      <rect
        x="22"
        y="22"
        width="468"
        height="468"
        rx="102"
        stroke={`url(#${rimGlossId})`}
        strokeWidth="6"
      />

      {/* World Globe Symbol */}
      <g
        stroke="#FFFFFF"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="268" cy="204" r="76" fill="#B91C1C" fillOpacity="0.28" />
        <ellipse cx="268" cy="204" rx="34" ry="76" />
        <path d="M194 204H342" />
        <path d="M206 164C244 176 292 176 330 164" />
      </g>

      {/* Price Tag Badge */}
      <g transform="translate(308 88)">
        <path
          d="M18 10H64L104 50C110 56 110 66 104 72L72 104C66 110 56 110 50 104L10 64V18C10 13.6 13.6 10 18 10Z"
          fill="#FFFFFF"
          stroke="#991B1B"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="38" r="10" fill="#DC2626" />
      </g>

      {/* Shopping Cart Basket & Handle */}
      <path
        d="M104 152H154L198 328H364L394 226H202"
        stroke="#FFFFFF"
        strokeWidth="24"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M184 274H378"
        stroke="#FFFFFF"
        strokeWidth="16"
        strokeLinecap="round"
      />

      {/* Cart Wheels */}
      <circle cx="216" cy="384" r="24" fill="#FFFFFF" />
      <circle cx="216" cy="384" r="9" fill="#B91C1C" />
      <circle cx="344" cy="384" r="24" fill="#FFFFFF" />
      <circle cx="344" cy="384" r="9" fill="#B91C1C" />
    </svg>
  );
};

interface BrandProps {
  logoClassName?: string;
  textClassName?: string;
}

export const PriceHubBrand: React.FC<BrandProps> = ({
  logoClassName = 'w-9 h-9',
  textClassName = 'text-base sm:text-lg',
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <PriceHubLogo className={logoClassName} />
      <span
        className={`font-display font-extrabold tracking-tight text-slate-900 dark:text-white leading-none ${textClassName}`}
      >
        PriceHub{' '}
        <span className="bg-gradient-to-r from-red-600 via-rose-600 to-red-500 dark:from-red-400 dark:via-rose-400 dark:to-amber-400 bg-clip-text text-transparent">
          Global
        </span>
      </span>
    </span>
  );
};
