interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  tone?: 'auto' | 'light';
}

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  tone = 'auto',
}: BrandLogoProps) {
  const iconBox =
    size === 'lg'
      ? 'w-11 h-11 sm:w-12 sm:h-12 rounded-2xl'
      : size === 'sm'
        ? 'w-7 h-7 rounded-lg'
        : 'w-8 h-8 sm:w-9 sm:h-9 rounded-xl';

  const svgSize = size === 'lg' ? 'w-6 h-6 sm:w-7 sm:h-7' : size === 'sm' ? 'w-4 h-4' : 'w-4 h-4 sm:w-5 sm:h-5';
  const wordmarkSize =
    size === 'lg' ? 'text-2xl sm:text-3xl' : size === 'sm' ? 'text-lg' : 'text-xl sm:text-2xl';

  const textColor =
    tone === 'light'
      ? 'text-[#FAF8F4]'
      : 'text-[#1E1B18] dark:text-[#FAF8F4]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <span
        aria-hidden="true"
        className={`${iconBox} bg-[#1E1B18] dark:bg-[#2B251E] border border-[#C48332]/40 flex items-center justify-center shadow-xs shrink-0`}
      >
        <svg viewBox="0 0 48 48" fill="none" className={svgSize}>
          {/* Warm amber reading lamp glow */}
          <circle cx="24" cy="10.5" r="3.2" fill="#E2A856" />
          {/* Left ivory page */}
          <path
            d="M9.5 16.5C14.2 13.8 19.6 13.8 24 16.5V37.5C19.6 35.1 14.2 35.1 9.5 37.5V16.5Z"
            fill="#FAF8F4"
          />
          {/* Right warm ochre page */}
          <path
            d="M38.5 16.5C33.8 13.8 28.4 13.8 24 16.5V37.5C28.4 35.1 33.8 35.1 38.5 37.5V16.5Z"
            fill="#C48332"
          />
          {/* Center spine line */}
          <path
            d="M24 16.5V37.5"
            stroke="#1E1B18"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className={`font-display ${wordmarkSize} font-semibold tracking-tight ${textColor}`}>
          R-Books
        </span>
      )}
    </span>
  );
}
