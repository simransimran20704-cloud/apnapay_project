import React from 'react';

export const PayEaseLogo = ({
  size = 'md',
  showTagline = false,
  tagline = 'Digital Wallet & Payments',
  inverted = false,
}) => {
  const iconBox =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : size === 'sm'
      ? 'w-8 h-8 rounded-xl'
      : 'w-10 h-10 rounded-xl';

  const svgSize = size === 'lg' ? 'w-8 h-8' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const titleSize = size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-base' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`${iconBox} ${
          inverted
            ? 'bg-[#B1C77A] ring-1 ring-[#E6E8C7]/40'
            : 'bg-gradient-to-br from-[#756052] to-[#A9876D] ring-1 ring-[#756052]/20'
        } flex items-center justify-center shadow-md shrink-0`}
      >
        <svg viewBox="0 0 28 28" className={svgSize} fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M7 6.5C7 5.67 7.67 5 8.5 5H16.2C19.6 5 22 7.2 22 10.4C22 13.6 19.6 15.8 16.2 15.8H11.5V22C11.5 22.55 11.05 23 10.5 23H8.5C7.67 23 7 22.33 7 21.5V6.5Z"
            fill={inverted ? '#343126' : '#FFFFFF'}
          />
          <path
            d="M11.5 9V12H16C17.2 12 18 11.35 18 10.5C18 9.65 17.2 9 16 9H11.5Z"
            fill={inverted ? '#B1C77A' : '#756052'}
          />
          <circle
            cx="19.5"
            cy="19.5"
            r="3.5"
            fill={inverted ? '#756052' : '#B1C77A'}
            stroke={inverted ? '#343126' : '#FFFFFF'}
            strokeWidth="1.5"
          />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="flex items-center gap-1.5">
          <span
            className={`${titleSize} font-extrabold tracking-tight ${
              inverted ? 'text-[#FFFFFF]' : 'text-[#343126] dark:text-[#F8F7F1]'
            }`}
          >
            Apny<span className={inverted ? 'text-[#B1C77A]' : 'text-[#756052] dark:text-[#B1C77A]'}>Pay</span>
          </span>
        </div>
        {showTagline && (
          <p
            className={`text-[11px] font-medium tracking-wide ${
              inverted ? 'text-[#E6E8C7]' : 'text-[#82796D] dark:text-[#C8BFB3]'
            }`}
          >
            {tagline}
          </p>
        )}
      </div>
    </div>
  );
};
