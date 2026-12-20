import { useEffect, useState } from 'react';

interface BookCoverProps {
  bookId: string;
  title: string;
  author?: string;
  category?: string;
  level?: string;
  languages?: string[];
  coverUrl?: string;
  isNovel?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const FALLBACK_PALETTES = [
  { bg: 'from-[#2B241E] to-[#1A1612]', border: 'border-[#D8A65E]/50', accent: 'text-[#E2B472]' },
  { bg: 'from-[#16332B] to-[#0E211C]', border: 'border-[#DEC186]/50', accent: 'text-[#E4C98E]' },
  { bg: 'from-[#1C2A3B] to-[#111A26]', border: 'border-[#D4B075]/50', accent: 'text-[#E2C289]' },
  { bg: 'from-[#3B1E24] to-[#241216]', border: 'border-[#E2A868]/50', accent: 'text-[#E8BB83]' },
] as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function BookCover({
  bookId,
  title,
  author = '',
  category = 'Classic',
  languages = ['en'],
  coverUrl,
  isNovel,
  size = 'md',
  className = '',
}: BookCoverProps) {
  const isLocalBook = bookId.startsWith('local_');
  const [imgFailed, setImgFailed] = useState(isLocalBook);
  const [loaded, setLoaded] = useState(false);

  const isArabic = languages.includes('ar') || bookId.startsWith('ar_') || /[\u0600-\u06FF]/.test(title);
  const params = new URLSearchParams();
  if (title) params.set('title', title);
  if (author) params.set('author', author);
  const queryStr = params.toString();

  const resolvedSrc = coverUrl
    ? coverUrl.includes('?')
      ? coverUrl
      : `${coverUrl}${queryStr ? `?${queryStr}` : ''}`
    : `/api/cover/${encodeURIComponent(bookId)}${queryStr ? `?${queryStr}` : ''}`;

  useEffect(() => {
    setImgFailed(isLocalBook);
    setLoaded(false);
  }, [resolvedSrc, isLocalBook]);

  const hash = hashString(`${bookId}:${title}`);
  const palette = FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length] ?? FALLBACK_PALETTES[0];
  const titleFontClass = isArabic ? 'font-arabic' : 'font-display';

  const getTitleSizeClass = () => {
    if (size === 'xs') return 'text-[10px] leading-tight';
    if (size === 'sm') return 'text-[11px] leading-tight';
    if (size === 'lg') return 'text-lg sm:text-xl leading-snug';
    return title.length > 26 ? 'text-[13px] leading-snug' : 'text-[15px] leading-tight';
  };

  const editionLabel = isArabic ? (isNovel ? 'رواية' : 'كتاب عربي') : category;

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className={`relative w-full h-full overflow-hidden select-none bg-[#231E19] ${className}`}
    >
      {/* Subtle loading shimmer while real book cover downloads */}
      {!imgFailed && !loaded && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-br ${palette.bg} animate-pulse`}
        />
      )}

      {!imgFailed ? (
        <img
          src={resolvedSrc}
          alt={`${title} book cover`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover object-center transition-all duration-300 group-hover:scale-[1.03] ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        <div
          className={`w-full h-full bg-gradient-to-br ${palette.bg} flex flex-col justify-between p-3 sm:p-4`}
        >
          <div className={`w-full h-full border ${palette.border} rounded-sm flex flex-col justify-between p-2.5 sm:p-3 text-center`}>
            {size !== 'xs' ? (
              <span className={`text-[9px] font-semibold tracking-[0.14em] uppercase ${palette.accent}`}>
                {editionLabel}
              </span>
            ) : (
              <span />
            )}

            <p className={`${titleFontClass} font-bold text-[#FAF6EE] [text-wrap:balance] line-clamp-3 ${getTitleSizeClass()}`}>
              {title}
            </p>

            {author && size !== 'xs' ? (
              <p className="text-[10px] text-[#E6DDD0] truncate">{author}</p>
            ) : (
              <span />
            )}
          </div>
        </div>
      )}

      {/* Subtle physical hardcover spine shadow on binding edge */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 ${
          isArabic ? 'right-0 bg-gradient-to-l' : 'left-0 bg-gradient-to-r'
        } w-2.5 from-black/35 via-black/10 to-transparent z-10`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 ${
          isArabic ? 'right-[5px]' : 'left-[5px]'
        } w-px bg-white/15 z-10`}
      />
    </div>
  );
}
