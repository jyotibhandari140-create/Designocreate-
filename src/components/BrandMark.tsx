import React from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect x="20" y="9" width="35" height="27" rx="6" fill="#1C2F66" />
    <rect x="14" y="16" width="35" height="27" rx="6" fill="#13787C" />
    <rect x="8" y="23" width="35" height="27" rx="6" fill="#23E2B8" />
    <path
      d="M21 30.5L32.5 36.5L21 42.5V30.5Z"
      fill="#090D16"
      stroke="#090D16"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M11 56C22 51.5 31 58.5 42 54.5C47 52.8 50 53 53 54"
      stroke="#EEF2F7"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect x="8.5" y="53" width="5.5" height="5.5" transform="rotate(45 11.25 55.75)" fill="#F59E22" />
    <rect x="29.5" y="52.5" width="5.5" height="5.5" transform="rotate(45 32.25 55.25)" fill="#F59E22" />
    <rect x="50" y="51" width="5.5" height="5.5" transform="rotate(45 52.75 53.75)" fill="#F59E22" />
  </svg>
);
