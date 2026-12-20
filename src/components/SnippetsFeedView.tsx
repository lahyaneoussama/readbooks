import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  Languages,
  Loader2,
  Square,
  Volume2,
} from 'lucide-react';
import {
  buildBookSummaryFromHook,
  HOOK_FEED_FILTERS,
  HOOK_FEED_ITEMS,
  type HookFeedItem,
  type HookFilterId,
} from '../data/hookSnippets';
import type { BookSummary, BookTextData, TranslationLanguage } from '../types/book';
import { fetchTranslationFast, getCachedTranslation } from '../utils/translationCache';
import { applyClearVoice, detectTextLang, playArabicTtsAudio, stopArabicTts } from '../utils/englishVoice';
import { BookCover } from './BookCover';

interface SnippetsFeedViewProps {
  savedIds: Set<string>;
  onBack: () => void;
  onStartReading: (book: BookSummary) => void;
  onOpenDetails: (book: BookSummary) => void;
  onToggleSave: (book: BookSummary) => void;
}

interface ExcerptState {
  text: string;
  loading: boolean;
  isLive: boolean;
}

function pickOpeningExcerpt(data: BookTextData, isArabic: boolean): string {
  const cleanLine = (raw: string) =>
    raw
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/(^|\s)_([^_]+)_(\s|$|[.,!?;:])/g, '$1$2$3')
      .replace(/_/g, '')
      .trim();

  const candidates: string[] = [];
  for (const ch of data.chapters.slice(0, 3)) {
    const titleLower = (ch.title || '').toLowerCase();
    if (/contents|preface|foreword|copyright|index|title page|table of|فهرس|تقديم|مقدمة الناشر/i.test(titleLower)) {
      continue;
    }
    for (const raw of ch.paragraphs) {
      const p = cleanLine(raw);
      if (p.length < 70) continue;
      if (/^(chapter|part|book|act|scene|section|gutenberg|transcriber|illustrated by|copyright|produced by)/i.test(p)) {
        continue;
      }
      if (/المؤلف|←|→/.test(p) && p.length < 180) continue;
      if (/^[IVXLCDM\d.\s\-—:]+$/.test(p)) continue;
      candidates.push(p);
      if (candidates.join(' ').length >= 240) break;
    }
    if (candidates.length > 0) break;
  }

  let combined = candidates.join(' ');
  if (!combined) {
    const firstPara = data.chapters[0]?.paragraphs?.map(cleanLine).find((p) => p.length > 40) || '';
    combined = firstPara;
  }

  const maxLen = isArabic ? 290 : 340;
  if (combined.length > maxLen) {
    const slice = combined.slice(0, maxLen);
    const lastStop = Math.max(
      slice.lastIndexOf('.'),
      slice.lastIndexOf('!'),
      slice.lastIndexOf('?'),
      slice.lastIndexOf('؟'),
      slice.lastIndexOf('؛'),
      slice.lastIndexOf('،')
    );
    combined = lastStop > 120 ? slice.slice(0, lastStop + 1) : `${slice.trim()}…`;
  }
  return combined;
}

export function SnippetsFeedView({
  savedIds,
  onBack,
  onStartReading,
  onOpenDetails,
  onToggleSave,
}: SnippetsFeedViewProps) {
  const [activeFilter, setActiveFilter] = useState<HookFilterId>('All');
  const [activeIndex, setActiveIndex] = useState(0);
  const [excerpts, setExcerpts] = useState<Record<string, ExcerptState>>({});
  const [translations, setTranslations] = useState<
    Record<string, { lang: TranslationLanguage; text: string; loading: boolean; error?: string }>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const fetchingIdsRef = useRef<Set<string>>(new Set());

  const items = useMemo(() => {
    if (activeFilter === 'All') return HOOK_FEED_ITEMS;
    return HOOK_FEED_ITEMS.filter((item) => item.filterGroup === activeFilter);
  }, [activeFilter]);

  // Reset scroll when filter changes
  useEffect(() => {
    setActiveIndex(0);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    stopArabicTts();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, [activeFilter]);

  // Stop speech when leaving view
  useEffect(() => {
    return () => {
      stopArabicTts();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Live-fetch authentic opening lines for active card + nearby cards
  const ensureExcerpt = useCallback(
    (item: HookFeedItem) => {
      if (excerpts[item.bookId] || fetchingIdsRef.current.has(item.bookId)) return;
      fetchingIdsRef.current.add(item.bookId);

      setExcerpts((prev) => ({
        ...prev,
        [item.bookId]: { text: item.fallbackSynopsis, loading: true, isLive: false },
      }));

      fetch(`/api/books/${encodeURIComponent(item.bookId)}/text`)
        .then(async (res) => {
          if (!res.ok) throw new Error('Excerpt unavailable');
          return (await res.json()) as BookTextData;
        })
        .then((data) => {
          const picked = pickOpeningExcerpt(data, item.language === 'ar');
          setExcerpts((prev) => ({
            ...prev,
            [item.bookId]: {
              text: picked || item.fallbackSynopsis,
              loading: false,
              isLive: Boolean(picked),
            },
          }));
        })
        .catch(() => {
          setExcerpts((prev) => ({
            ...prev,
            [item.bookId]: { text: item.fallbackSynopsis, loading: false, isLive: false },
          }));
        })
        .finally(() => {
          fetchingIdsRef.current.delete(item.bookId);
        });
    },
    [excerpts]
  );

  useEffect(() => {
    const windowItems = [items[activeIndex], items[activeIndex + 1], items[activeIndex - 1]].filter(
      (x): x is HookFeedItem => Boolean(x)
    );
    windowItems.forEach((item) => ensureExcerpt(item));
  }, [activeIndex, items, ensureExcerpt]);

  // Track active card as user scrolls/swipes
  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const idx = Number(entry.target.getAttribute('data-index'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.55, 0.75] }
    );

    cardRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [items]);

  const scrollToIndex = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIdx));
      const target = cardRefs.current[clamped];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveIndex(clamped);
    },
    [items.length]
  );

  // Desktop keyboard navigation (Up/Down, J/K, Escape)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, scrollToIndex, onBack]);

  const handleTranslate = async (item: HookFeedItem, targetLang: TranslationLanguage) => {
    const excerptObj = excerpts[item.bookId];
    const sourceText = excerptObj?.text || item.fallbackSynopsis;
    const key = `${item.bookId}`;
    const existing = translations[key];

    if (existing && existing.lang === targetLang && existing.text && !existing.error) {
      // Toggle closed on second tap
      setTranslations((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }

    const instantHit = getCachedTranslation(sourceText, targetLang);
    if (instantHit) {
      setTranslations((prev) => ({
        ...prev,
        [key]: { lang: targetLang, text: instantHit.translatedText, loading: false },
      }));
      return;
    }

    setTranslations((prev) => ({
      ...prev,
      [key]: { lang: targetLang, text: '', loading: true },
    }));

    try {
      const data = await fetchTranslationFast({
        text: sourceText,
        targetLang,
      });
      setTranslations((prev) => ({
        ...prev,
        [key]: { lang: targetLang, text: data.translatedText || '', loading: false },
      }));
    } catch {
      setTranslations((prev) => ({
        ...prev,
        [key]: {
          lang: targetLang,
          text: item.darijaTeaser,
          loading: false,
          error: 'Live translation paused — showing quick summary in Darija.',
        },
      }));
    }
  };

  const handleSpeak = (item: HookFeedItem) => {
    if (speakingId === item.bookId) {
      stopArabicTts();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingId(null);
      return;
    }
    stopArabicTts();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const text = excerpts[item.bookId]?.text || item.fallbackSynopsis;
    const lang = detectTextLang(text, item.language === 'ar' ? 'ar' : 'en');
    setSpeakingId(item.bookId);

    if (lang === 'ar') {
      void playArabicTtsAudio(text, {
        rate: 0.96,
        onEnd: () => setSpeakingId(null),
        onError: () => setSpeakingId(null),
      });
      return;
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeakingId(null);
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    applyClearVoice(utter, 'en');
    utter.rate = 0.96;
    utter.onend = () => setSpeakingId(null);
    utter.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      setSpeakingId(null);
    };
    window.speechSynthesis.speak(utter);
  };

  const handleCopy = async (item: HookFeedItem) => {
    const text = excerpts[item.bookId]?.text || item.fallbackSynopsis;
    const payload = `“${text}”\n— ${item.title} (${item.author})`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedId(item.bookId);
      setTimeout(() => setCopiedId((prev) => (prev === item.bookId ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure in restricted iframes
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#12100D] text-[#FAF8F4] flex flex-col">
      {/* Slim Top Overlay Header */}
      <div className="absolute top-0 inset-x-0 z-30 bg-gradient-to-b from-black/80 via-black/45 to-transparent pt-safe">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-3 pb-2 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Discover"
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 flex items-center justify-center text-white shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {HOOK_FEED_FILTERS.map((f) => {
              const active = activeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer backdrop-blur-md border ${
                    active
                      ? 'bg-[#C48332] border-[#C48332] text-white'
                      : 'bg-black/35 border-white/15 text-white/85 hover:bg-white/15'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <span className="hidden sm:inline-block text-xs font-semibold tabular-nums text-white/75 shrink-0 px-2">
            {activeIndex + 1} / {items.length}
          </span>
        </div>
      </div>

      {/* Vertical Full-Screen Reels Snap Container */}
      <div
        ref={feedRef}
        className="flex-1 overflow-y-auto snap-y snap-mandatory no-scrollbar overscroll-contain"
      >
        {items.map((item, idx) => {
          const bookSummary = buildBookSummaryFromHook(item);
          const isSaved = savedIds.has(item.bookId);
          const excerptState = excerpts[item.bookId];
          const excerptText = excerptState?.text || item.fallbackSynopsis;
          const transState = translations[item.bookId];
          const isArabic = item.language === 'ar';
          const isSpeaking = speakingId === item.bookId;

          return (
            <section
              key={item.bookId}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              data-index={idx}
              className={`relative h-[100dvh] w-full snap-start snap-always flex flex-col justify-between overflow-hidden bg-gradient-to-br ${item.accentClass}`}
            >
              {/* Soft Ambient Book Cover Backdrop */}
              <img
                src={`/api/cover/${item.bookId}`}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                loading={Math.abs(idx - activeIndex) <= 1 ? 'eager' : 'lazy'}
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover opacity-20 blur-2xl scale-110"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/85"
              />

              {/* Main Literary Card Content */}
              <div className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 pt-20 sm:pt-24 pb-4 flex items-center">
                <div className="w-full flex items-end sm:items-center gap-3 sm:gap-8">
                  {/* Text Column */}
                  <div className="flex-1 min-w-0 space-y-4 sm:space-y-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className={`uppercase tracking-wider ${item.badgeColorClass}`}>
                        {item.category}
                      </span>
                      {item.era && (
                        <span className="text-white/50">· {item.era === 'modern' ? '20th Century' : item.era === 'ancient' ? 'Heritage' : 'Classic'}</span>
                      )}
                      {item.level && (
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-white/90 text-[11px]">
                          {item.level}
                        </span>
                      )}
                      <span className="sm:hidden ml-auto text-[11px] tabular-nums text-white/55">
                        {idx + 1}/{items.length}
                      </span>
                    </div>

                    {/* Punchy Moroccan Darija Teaser */}
                    <p
                      dir="rtl"
                      className="font-arabic text-sm sm:text-base text-amber-200/95 leading-relaxed bg-white/8 border border-white/12 rounded-2xl px-4 py-2.5 backdrop-blur-xs"
                    >
                      {item.darijaTeaser}
                    </p>

                    {/* Authentic Live Opening Lines */}
                    <div className="space-y-2">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-white/50 font-semibold">
                        {excerptState?.isLive ? 'Opening Lines · Chapter 1' : 'Inside the Book'}
                      </p>

                      {excerptState?.loading ? (
                        <div className="space-y-2.5 py-2">
                          <div className="h-5 w-11/12 rounded-lg bg-white/10 animate-pulse" />
                          <div className="h-5 w-full rounded-lg bg-white/10 animate-pulse" />
                          <div className="h-5 w-3/4 rounded-lg bg-white/10 animate-pulse" />
                        </div>
                      ) : (
                        <blockquote
                          dir={isArabic ? 'rtl' : 'ltr'}
                          className={`${
                            isArabic ? 'font-arabic text-xl sm:text-3xl leading-[1.8]' : 'font-display text-xl sm:text-3xl leading-[1.45]'
                          } text-[#FAF6EE] font-medium max-h-[34dvh] overflow-y-auto no-scrollbar`}
                        >
                          “{excerptText}”
                        </blockquote>
                      )}
                    </div>

                    {/* 1-Tap Translation Buttons */}
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {isArabic ? (
                          <button
                            type="button"
                            onClick={() => handleTranslate(item, 'en')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                              transState?.lang === 'en'
                                ? 'bg-[#C48332] border-[#C48332] text-white'
                                : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                            }`}
                          >
                            <Languages className="w-3.5 h-3.5" />
                            <span>Translate to English</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleTranslate(item, 'darija')}
                              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                                transState?.lang === 'darija'
                                  ? 'bg-[#C48332] border-[#C48332] text-white'
                                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                              }`}
                            >
                              <Languages className="w-3.5 h-3.5" />
                              <span>ترجم بالدارجة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTranslate(item, 'ar')}
                              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                transState?.lang === 'ar'
                                  ? 'bg-[#C48332] border-[#C48332] text-white'
                                  : 'bg-white/8 hover:bg-white/18 border-white/12 text-white/85'
                              }`}
                            >
                              العربية
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTranslate(item, 'fr')}
                              className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                transState?.lang === 'fr'
                                  ? 'bg-[#C48332] border-[#C48332] text-white'
                                  : 'bg-white/8 hover:bg-white/18 border-white/12 text-white/85'
                              }`}
                            >
                              FR
                            </button>
                          </>
                        )}
                      </div>

                      {transState && (
                        <div className="p-3.5 rounded-2xl bg-black/45 border border-amber-400/30 backdrop-blur-md">
                          {transState.loading ? (
                            <div className="flex items-center gap-2 text-xs text-amber-200">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Translating...</span>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <p
                                dir={transState.lang === 'ar' || transState.lang === 'darija' ? 'rtl' : 'ltr'}
                                className={`${
                                  transState.lang === 'ar' || transState.lang === 'darija' ? 'font-arabic text-sm sm:text-base leading-relaxed' : 'text-sm leading-relaxed'
                                } text-amber-50`}
                              >
                                {transState.text}
                              </p>
                              {transState.error && (
                                <p className="text-[11px] text-amber-200/70">{transState.error}</p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reels-Style Action Rail (Right Side) */}
                  <div className="flex flex-col items-center gap-3.5 pb-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSpeak(item)}
                      aria-label={isSpeaking ? 'Stop audio' : 'Listen to opening lines'}
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`w-11 h-11 rounded-full border flex items-center justify-center backdrop-blur-md transition-colors ${
                          isSpeaking
                            ? 'bg-[#C48332] border-[#C48332] text-white'
                            : 'bg-white/10 border-white/20 text-white group-hover:bg-white/20'
                        }`}
                      >
                        {isSpeaking ? <Square className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
                      </span>
                      <span className="text-[10px] font-medium text-white/75">{isSpeaking ? 'Stop' : 'Listen'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleSave(bookSummary)}
                      aria-label={isSaved ? 'Remove bookmark' : 'Save book'}
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span
                        className={`w-11 h-11 rounded-full border flex items-center justify-center backdrop-blur-md transition-colors ${
                          isSaved
                            ? 'bg-[#C48332] border-[#C48332] text-white'
                            : 'bg-white/10 border-white/20 text-white group-hover:bg-white/20'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                      </span>
                      <span className="text-[10px] font-medium text-white/75">{isSaved ? 'Saved' : 'Save'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      aria-label="Copy lines"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span className="w-11 h-11 rounded-full bg-white/10 border border-white/20 group-hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-md transition-colors">
                        {copiedId === item.bookId ? (
                          <Check className="w-4 h-4 text-emerald-300" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </span>
                      <span className="text-[10px] font-medium text-white/75">
                        {copiedId === item.bookId ? 'Copied' : 'Copy'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenDetails(bookSummary)}
                      aria-label="Book details"
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                    >
                      <span className="w-11 h-11 rounded-full bg-white/10 border border-white/20 group-hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-md transition-colors">
                        <Info className="w-4 h-4" />
                      </span>
                      <span className="text-[10px] font-medium text-white/75">Info</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Bottom Book Card & CTA Strip */}
              <div className="relative z-10 pb-safe">
                <div className="max-w-4xl mx-auto px-4 sm:px-8 pb-4 sm:pb-6 pt-3 flex items-center justify-between gap-3 border-t border-white/10 bg-black/35 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => onOpenDetails(bookSummary)}
                    className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  >
                    <div className="w-11 h-16 sm:w-12 sm:h-[72px] rounded-lg overflow-hidden shrink-0 ring-1 ring-white/25 shadow-lg">
                      <BookCover
                        bookId={item.bookId}
                        title={item.title}
                        author={item.author}
                        category={item.category}
                        languages={[item.language]}
                        size="xs"
                      />
                    </div>
                    <div className="min-w-0" dir={isArabic ? 'rtl' : 'ltr'}>
                      <p className={`${isArabic ? 'font-arabic' : 'font-display'} font-semibold text-sm sm:text-base text-white truncate group-hover:text-amber-200 transition-colors`}>
                        {item.title}
                      </p>
                      <p className="text-xs text-white/65 truncate">{item.author}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Desktop Up / Down Quick Buttons */}
                    <div className="hidden sm:flex items-center gap-1 mr-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => scrollToIndex(idx - 1)}
                        aria-label="Previous book"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 border border-white/15 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === items.length - 1}
                        onClick={() => scrollToIndex(idx + 1)}
                        aria-label="Next book"
                        className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 border border-white/15 flex items-center justify-center cursor-pointer"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartReading(bookSummary)}
                      className="min-h-[42px] px-4 sm:px-5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shadow-lg"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Read Book</span>
                    </button>
                  </div>
                </div>

                {/* Gentle Scroll Cue on Card #1 */}
                {idx === 0 && items.length > 1 && (
                  <div className="sm:hidden flex items-center justify-center gap-1 py-1 bg-black/50 text-[10px] text-white/60">
                    <ChevronDown className="w-3 h-3 animate-bounce" />
                    <span>Swipe up for the next book</span>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
