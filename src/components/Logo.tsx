import React, { useId } from 'react';

interface LogoProps {
  className?: string;
}

export const PriceHubLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  const navyGradId = `phg-navy-${uid}`;
  const amberGradId = `phg-amber-${uid}`;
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
          id={navyGradId}
          x1="24"
          y1="16"
          x2="488"
          y2="496"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#232F3E" />
          <stop offset="55%" stopColor="#131921" />
          <stop offset="100%" stopColor="#0F1111" />
        </linearGradient>
        <linearGradient
          id={amberGradId}
          x1="120"
          y1="120"
          x2="410"
          y2="420"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFD814" />
          <stop offset="60%" stopColor="#FF9900" />
          <stop offset="100%" stopColor="#E47911" />
        </linearGradient>
        <linearGradient
          id={rimGlossId}
          x1="64"
          y1="32"
          x2="448"
          y2="480"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FF9900" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#FFD814" stopOpacity="0.18" />
        </linearGradient>
      </defs>

      {/* Deep Amazon Navy Badge */}
      <rect
        x="16"
        y="16"
        width="480"
        height="480"
        rx="108"
        fill={`url(#${navyGradId})`}
      />
      <rect
        x="22"
        y="22"
        width="468"
        height="468"
        rx="102"
        stroke={`url(#${rimGlossId})`}
        strokeWidth="8"
      />

      {/* World Globe Symbol */}
      <g
        stroke="#FFFFFF"
        strokeWidth="16"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="268" cy="196" r="74" fill="#232F3E" fillOpacity="0.65" />
        <ellipse cx="268" cy="196" rx="33" ry="74" />
        <path d="M196 196H340" />
        <path d="M208 158C244 170 292 170 328 158" />
      </g>

      {/* Warm Amazon Amber Price Tag Badge */}
      <g transform="translate(308 84)">
        <path
          d="M18 10H64L104 50C110 56 110 66 104 72L72 104C66 110 56 110 50 104L10 64V18C10 13.6 13.6 10 18 10Z"
          fill={`url(#${amberGradId})`}
          stroke="#131921"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="38" r="10" fill="#131921" />
      </g>

      {/* Shopping Cart Basket */}
      <path
        d="M104 148H154L198 318H364L394 218H202"
        stroke="#FFFFFF"
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M184 268H376"
        stroke="#FFD814"
        strokeWidth="14"
        strokeLinecap="round"
      />

      {/* Signature Warm Orange Smile Curve Under Cart */}
      <path
        d="M150 388C218 430 314 432 376 384"
        stroke="#FF9900"
        strokeWidth="18"
        strokeLinecap="round"
      />
      <path
        d="M352 374L382 382L374 412"
        stroke="#FF9900"
        strokeWidth="14"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cart Wheels */}
      <circle cx="216" cy="356" r="21" fill="#FFD814" />
      <circle cx="216" cy="356" r="8" fill="#131921" />
      <circle cx="336" cy="356" r="21" fill="#FFD814" />
      <circle cx="336" cy="356" r="8" fill="#131921" />
    </svg>
  );
};

interface BrandProps {
  logoClassName?: string;
  textClassName?: string;
  onDarkHeader?: boolean;
}

export const PriceHubBrand: React.FC<BrandProps> = ({
  logoClassName = 'w-9 h-9',
  textClassName = 'text-base sm:text-lg',
  onDarkHeader = false,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <PriceHubLogo className={logoClassName} />
      <span
        className={`font-display font-extrabold tracking-tight leading-none ${
          onDarkHeader ? 'text-white' : 'text-[#0F1111] dark:text-white'
        } ${textClassName}`}
      >
        PriceHub{' '}
        <span className="bg-gradient-to-r from-[#FF9900] via-[#FFB84D] to-[#FFD814] bg-clip-text text-transparent">
          Global
        </span>
      </span>
    </span>
  );
};
