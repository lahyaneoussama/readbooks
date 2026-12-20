import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
} from 'lucide-react';
import type { BookSummary, BookTextData } from '../types/book';
import { applyClearVoice, detectTextLang, playArabicTtsAudio, stopArabicTts } from '../utils/englishVoice';
import { BookCover } from './BookCover';

interface AudioPlayerViewProps {
  book: BookSummary;
  initialChapterIndex?: number;
  onBack: () => void;
  onSwitchToReader: (chapterIndex: number) => void;
}

export function AudioPlayerView({
  book,
  initialChapterIndex = 0,
  onBack,
  onSwitchToReader,
}: AudioPlayerViewProps) {
  const [textData, setTextData] = useState<BookTextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [chapterIdx, setChapterIdx] = useState(initialChapterIndex);
  const [paragraphIdx, setParagraphIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const isPlayingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/books/${book.id}/text`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BookTextData | null) => {
        if (!cancelled && data) {
          setTextData(data);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      isPlayingRef.current = false;
      stopArabicTts();
      window.speechSynthesis?.cancel();
    };
  }, [book.id]);

  const currentChapter = textData?.chapters[chapterIdx];
  const paragraphs = currentChapter?.paragraphs || [];

  const speakParagraph = (chIndex: number, pIndex: number, speechRate: number) => {
    if (!textData) return;
    stopArabicTts();
    window.speechSynthesis?.cancel();

    const ch = textData.chapters[chIndex];
    if (!ch) return;
    const text = ch.paragraphs[pIndex];
    if (!text) {
      // Advance to next chapter if available
      if (chIndex + 1 < textData.chapters.length) {
        setChapterIdx(chIndex + 1);
        setParagraphIdx(0);
        speakParagraph(chIndex + 1, 0, speechRate);
      } else {
        setIsPlaying(false);
        isPlayingRef.current = false;
      }
      return;
    }

    const isArabicBook = book.languages.includes('ar');
    const lang = detectTextLang(text, isArabicBook ? 'ar' : 'en');

    if (lang === 'ar') {
      void playArabicTtsAudio(text, {
        rate: speechRate,
        onEnd: () => {
          if (isPlayingRef.current) {
            const nextP = pIndex + 1;
            setParagraphIdx(nextP);
            speakParagraph(chIndex, nextP, speechRate);
          }
        },
        onError: () => {
          setIsPlaying(false);
          isPlayingRef.current = false;
        },
      });
      return;
    }

    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(text);
    applyClearVoice(utterance, 'en');
    utterance.rate = speechRate;

    utterance.onend = () => {
      if (isPlayingRef.current) {
        const nextP = pIndex + 1;
        setParagraphIdx(nextP);
        speakParagraph(chIndex, nextP, speechRate);
      }
    };

    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      setIsPlaying(false);
      isPlayingRef.current = false;
    };

    window.speechSynthesis.speak(utterance);
  };

  const togglePlay = () => {
    if (!textData) return;
    if (isPlaying) {
      stopArabicTts();
      window.speechSynthesis?.cancel();
      setIsPlaying(false);
      isPlayingRef.current = false;
    } else {
      setIsPlaying(true);
      isPlayingRef.current = true;
      speakParagraph(chapterIdx, paragraphIdx, rate);
    }
  };

  const skipParagraph = (delta: number) => {
    if (!currentChapter) return;
    const next = Math.max(0, Math.min(paragraphs.length - 1, paragraphIdx + delta));
    setParagraphIdx(next);
    if (isPlaying) {
      speakParagraph(chapterIdx, next, rate);
    }
  };

  const changeChapter = (delta: number) => {
    if (!textData) return;
    const next = Math.max(0, Math.min(textData.chapters.length - 1, chapterIdx + delta));
    setChapterIdx(next);
    setParagraphIdx(0);
    if (isPlaying) {
      speakParagraph(next, 0, rate);
    }
  };

  const handleRateChange = (nextRate: number) => {
    setRate(nextRate);
    if (isPlaying) {
      speakParagraph(chapterIdx, paragraphIdx, nextRate);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-4 pb-16 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => {
            isPlayingRef.current = false;
            stopArabicTts();
            window.speechSynthesis?.cancel();
            onBack();
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] cursor-pointer min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          onClick={() => {
            isPlayingRef.current = false;
            stopArabicTts();
            window.speechSynthesis?.cancel();
            onSwitchToReader(chapterIdx);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-[#C48332]" />
          <span>Back to Reading</span>
        </button>
      </div>

      <section className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl p-4 sm:p-10 text-center space-y-6 sm:space-y-8">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A86D24] dark:text-[#E2A856] tabular-nums">
            {currentChapter ? `Chapter ${chapterIdx + 1} of ${textData?.chapters.length}` : 'Audio Narration'}
          </p>
          <h1 dir="auto" className={`text-xl sm:text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] ${book.languages.includes('ar') ? 'font-arabic' : 'font-display'}`}>
            {book.title}
          </h1>
          <p dir="auto" className="text-xs sm:text-sm text-[#6E675F] dark:text-[#A79E93] truncate">
            {currentChapter?.title || book.authors.map((a) => a.name).join(', ')}
          </p>
        </div>

        {/* Cover & Acoustic Artwork */}
        <div className="relative w-44 h-44 sm:w-64 sm:h-64 mx-auto rounded-3xl overflow-hidden border border-[#E6E0D4] dark:border-[#342F28]">
          <img
            src="/src/assets/images/audiobook_cover_accent_1797605232568.jpg"
            alt="Audiobook visual"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
            <div className="w-24 h-34 sm:w-28 sm:h-40 rounded-xl overflow-hidden shadow-lg border border-white/40">
              <BookCover
                bookId={book.id}
                title={book.title}
                author={book.authors.map((a) => a.name).join(', ')}
                category={book.category}
                level={book.level}
                languages={book.languages}
                coverUrl={book.coverUrl}
                isNovel={book.isNovel}
                size="sm"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-[#6E675F]">
            <Loader2 className="w-4 h-4 animate-spin text-[#C48332]" />
            <span>Preparing chapter audio...</span>
          </div>
        ) : (
          <>
            {/* Live Paragraph Being Narrated */}
            <div
              dir={book.languages.includes('ar') ? 'rtl' : 'ltr'}
              className={`bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-5 max-h-44 overflow-y-auto ${
                book.languages.includes('ar') ? 'text-right' : 'text-left'
              }`}
            >
              <p className="text-xs font-medium text-[#A86D24] dark:text-[#E2A856] mb-1.5 tabular-nums flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                <span>
                  Paragraph {paragraphIdx + 1} of {paragraphs.length}
                </span>
              </p>
              <p
                className={`text-[15px] text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed ${
                  book.languages.includes('ar') ? 'font-arabic text-base' : 'font-book'
                }`}
              >
                {paragraphs[paragraphIdx] || 'Press play to begin narration.'}
              </p>
            </div>

            {/* Waveform Progress Bar */}
            <div className="space-y-2">
              <div className="h-2 rounded-full bg-[#EFEAE0] dark:bg-[#342F28] overflow-hidden">
                <div
                  className="h-full bg-[#C48332] transition-all"
                  style={{
                    width: `${paragraphs.length ? Math.round(((paragraphIdx + 1) / paragraphs.length) * 100) : 0}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                <span>Paragraph {paragraphIdx + 1}</span>
                <span>{paragraphs.length} total</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="flex items-center justify-center gap-2.5 sm:gap-6">
              <button
                type="button"
                onClick={() => changeChapter(-1)}
                disabled={chapterIdx === 0}
                aria-label="Previous chapter"
                className="min-h-[44px] min-w-[44px] rounded-full border border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-center text-[#1E1B18] dark:text-[#FAF8F4] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => skipParagraph(-1)}
                aria-label="Previous paragraph"
                className="min-h-[44px] min-w-[44px] rounded-full border border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-center text-[#1E1B18] dark:text-[#FAF8F4] cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause narration' : 'Play narration'}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#C48332] hover:bg-[#A86D24] text-white flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" /> : <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => skipParagraph(1)}
                aria-label="Next paragraph"
                className="min-h-[44px] min-w-[44px] rounded-full border border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-center text-[#1E1B18] dark:text-[#FAF8F4] cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => changeChapter(1)}
                disabled={!textData || chapterIdx >= textData.chapters.length - 1}
                aria-label="Next chapter"
                className="min-h-[44px] min-w-[44px] rounded-full border border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-center text-[#1E1B18] dark:text-[#FAF8F4] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Narration Speed */}
            <div className="flex items-center justify-center gap-2">
              {[0.85, 1, 1.25, 1.5].map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => handleRateChange(speed)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    rate === speed
                      ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                      : 'bg-[#FAF8F4] dark:bg-[#181614] text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
                  }`}
                >
                  {speed}x
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
