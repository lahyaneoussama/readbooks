import { useState } from 'react';

interface BookCoverProps {
  bookId: string;
  title: string;
  author?: string;
  category?: string;
  level?: string;
  languages?: string[];
  isNovel?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const ARTWORKS = {
  classic: '/src/assets/images/cover_art_classic_fiction_1797609321211.jpg',
  mystery: '/src/assets/images/cover_art_mystery_gothic_1797609320777.jpg',
  adventure: '/src/assets/images/cover_art_adventure_voyage_1797609320781.jpg',
  romance: '/src/assets/images/cover_art_romance_poetry_1797609322268.jpg',
  cosmos: '/src/assets/images/cover_art_fantasy_cosmos_1797609322016.jpg',
  arabic: '/src/assets/images/cover_art_arabic_heritage_1797609322162.jpg',
  sanctuary: '/src/assets/images/hero_reading_sanctuary_1797605234246.jpg',
  archive: '/src/assets/images/reader_welcome_art_1797605233944.jpg',
} as const;

const COVER_TINTS = [
  'from-[#14110E]/90 via-[#14110E]/25 to-black/15',
  'from-[#101A26]/92 via-[#101A26]/28 to-[#0F1B2B]/15',
  'from-[#13221C]/92 via-[#13221C]/28 to-[#0F241D]/15',
  'from-[#261217]/92 via-[#261217]/28 to-[#2B1219]/15',
  'from-[#221911]/92 via-[#221911]/28 to-[#2A1D12]/15',
] as const;

const OBJECT_POSITIONS = ['object-center', 'object-top', 'object-bottom'] as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickArtwork(bookId: string, category: string, isArabic: boolean, hash: number): string {
  const cat = category.toLowerCase();

  if (isArabic) {
    const pool = [ARTWORKS.arabic, ARTWORKS.cosmos, ARTWORKS.romance, ARTWORKS.classic];
    if (bookId === 'ar_broken_wings' || cat.includes('romance')) return ARTWORKS.romance;
    if (bookId === 'ar_1001_nights' || cat.includes('fantasy')) return ARTWORKS.cosmos;
    return pool[hash % pool.length] ?? ARTWORKS.arabic;
  }

  if (cat.includes('mystery') || cat.includes('gothic') || cat.includes('horror')) {
    const pool = [ARTWORKS.mystery, ARTWORKS.cosmos, ARTWORKS.archive];
    return pool[hash % pool.length] ?? ARTWORKS.mystery;
  }
  if (cat.includes('adventure') || cat.includes('history')) {
    const pool = [ARTWORKS.adventure, ARTWORKS.classic, ARTWORKS.sanctuary];
    return pool[hash % pool.length] ?? ARTWORKS.adventure;
  }
  if (cat.includes('romance') || cat.includes('poetry') || cat.includes('drama')) {
    const pool = [ARTWORKS.romance, ARTWORKS.classic, ARTWORKS.sanctuary];
    return pool[hash % pool.length] ?? ARTWORKS.romance;
  }
  if (cat.includes('sci') || cat.includes('fantasy')) {
    const pool = [ARTWORKS.cosmos, ARTWORKS.adventure, ARTWORKS.mystery];
    return pool[hash % pool.length] ?? ARTWORKS.cosmos;
  }

  const generalPool = [
    ARTWORKS.classic,
    ARTWORKS.romance,
    ARTWORKS.adventure,
    ARTWORKS.mystery,
    ARTWORKS.cosmos,
    ARTWORKS.sanctuary,
  ];
  return generalPool[hash % generalPool.length] ?? ARTWORKS.classic;
}

export function BookCover({
  bookId,
  title,
  author = '',
  category = 'Fiction',
  level,
  languages = ['en'],
  isNovel,
  size = 'md',
  className = '',
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const isArabic = languages.includes('ar');
  const hash = hashString(`${bookId}:${title}`) >>> 0;
  const artwork = pickArtwork(bookId, category, isArabic, hash);
  const tintGradient = COVER_TINTS[(hash >>> 3) % COVER_TINTS.length] ?? COVER_TINTS[0];
  const objPos = OBJECT_POSITIONS[(hash >>> 5) % OBJECT_POSITIONS.length] ?? 'object-center';

  const isLongTitle = title.length > 26;
  const titleFontClass = isArabic ? 'font-arabic' : 'font-display';

  const getTitleSizeClass = () => {
    if (size === 'xs') return 'text-[10px] leading-tight';
    if (size === 'sm') return 'text-[11px] leading-tight';
    if (size === 'lg') return isLongTitle ? 'text-lg sm:text-xl leading-snug' : 'text-xl sm:text-2xl leading-tight';
    return isLongTitle ? 'text-[13px] sm:text-[15px] leading-snug' : 'text-[15px] sm:text-[17px] leading-tight';
  };

  const editionNote = isArabic
    ? isNovel
      ? 'رواية'
      : 'أدب عربي'
    : level
      ? `Level ${level}`
      : category;

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className={`relative w-full h-full overflow-hidden select-none bg-[#231E19] ${className}`}
    >
      {/* Full-bleed illustrated backdrop */}
      {!imgFailed ? (
        <img
          src={artwork}
          alt={`${title} cover`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          loading="lazy"
          className={`w-full h-full object-cover ${objPos} scale-[1.08] transition-transform duration-500 group-hover:scale-[1.12]`}
        />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-[#2B251F] via-[#1E1A16] to-[#14110E]" />
      )}

      {/* Smooth editorial scrim */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-t ${tintGradient}`}
      />

      {/* Realistic physical book spine crease & highlight */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 ${
          isArabic ? 'right-0 bg-gradient-to-l' : 'left-0 bg-gradient-to-r'
        } w-3 from-black/45 via-black/15 to-transparent z-10`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 ${
          isArabic ? 'right-[7px]' : 'left-[7px]'
        } w-px bg-white/20 z-10`}
      />

      {/* Clean cover typography without boxy overlays */}
      <div className="relative z-10 h-full flex flex-col justify-between p-3 sm:p-4">
        <div className="flex items-center justify-between">
          {size !== 'xs' && (
            <span className="text-[9px] sm:text-[10px] font-semibold tracking-[0.14em] uppercase text-[#F5DFBA]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
              {editionNote}
            </span>
          )}
        </div>

        <div className="space-y-1">
          <p
            className={`${titleFontClass} font-bold text-[#FAF6EE] [text-wrap:balance] line-clamp-3 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)] ${getTitleSizeClass()}`}
          >
            {title}
          </p>
          {author && size !== 'xs' && (
            <p className="text-[10px] sm:text-[11px] text-[#E6C58E] font-medium truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              {author}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
