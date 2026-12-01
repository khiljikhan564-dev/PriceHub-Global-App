import React, { useId } from 'react';

interface LogoProps {
  className?: string;
}

export const PriceHubLogo: React.FC<LogoProps> = ({ className = 'w-9 h-9' }) => {
  const uid = useId().replace(/:/g, '');
  const navyGradId = `phg-navy-${uid}`;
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
          <stop offset="52%" stopColor="#131921" />
          <stop offset="100%" stopColor="#0F141B" />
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
          <stop offset="100%" stopColor="#F3F3F3" stopOpacity="0.16" />
        </linearGradient>
      </defs>

      {/* Original Rounded-Square Shape in Deep Dark Navy */}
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
        strokeWidth="6"
      />

      {/* World Globe emerging cleanly from the Shopping Cart */}
      <g
        stroke="#FFFFFF"
        strokeWidth="18"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="268" cy="204" r="76" fill="#232F3E" fillOpacity="0.55" />
        <ellipse cx="268" cy="204" rx="34" ry="76" stroke="#F3F3F3" />
        <path d="M194 204H342" stroke="#F3F3F3" />
        <path d="M206 164C244 176 292 176 330 164" stroke="#F3F3F3" />
      </g>

      {/* Original Price Tag in Warm Orange Accent attached at upper-right */}
      <g transform="translate(308 88)">
        <path
          d="M18 10H64L104 50C110 56 110 66 104 72L72 104C66 110 56 110 50 104L10 64V18C10 13.6 13.6 10 18 10Z"
          fill="#FF9900"
          stroke="#131921"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <circle cx="38" cy="38" r="10" fill="#131921" />
      </g>

      {/* Original Crisp White Shopping Cart Frame & Basket */}
      <path
        d="M104 152H154L198 328H364L394 226H202"
        stroke="#FFFFFF"
        strokeWidth="24"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M184 274H378"
        stroke="#F3F3F3"
        strokeWidth="16"
        strokeLinecap="round"
      />

      {/* Original Cart Wheels in Warm Orange Accent */}
      <circle cx="216" cy="384" r="24" fill="#FF9900" />
      <circle cx="216" cy="384" r="9" fill="#131921" />
      <circle cx="344" cy="384" r="24" fill="#FF9900" />
      <circle cx="344" cy="384" r="9" fill="#131921" />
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
          onDarkHeader ? 'text-white' : 'text-[#131921] dark:text-white'
        } ${textClassName}`}
      >
        PriceHub <span className="text-[#FF9900]">Global</span>
      </span>
    </span>
  );
};
