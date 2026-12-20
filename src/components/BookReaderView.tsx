import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Highlighter,
  Languages,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  NotebookPen,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ReaderPreferences } from '../hooks/useReaderStore';
import type {
  BookSummary,
  BookTextData,
  HighlightColor,
  ReaderFont,
  ReaderPageWidth,
  ReaderSidePadding,
  ReaderTheme,
  ReadingNote,
  TranslationLanguage,
  TranslationResult,
  WordDefinition,
} from '../types/book';
import { isLocalBookId, loadCustomBookText } from '../utils/customBooks';
import {
  applyClearVoice,
  detectTextLang,
  getShortVoiceLabel,
  playArabicTtsAudio,
  stopArabicTts,
} from '../utils/englishVoice';
import {
  cleanChapterTitle,
  formatChapterParagraphs,
  type FormattedBlockKind,
} from '../utils/formatBookText';
import { fetchTranslationFast, getCachedTranslation } from '../utils/translationCache';

interface BookReaderViewProps {
  book: BookSummary;
  initialChapterIndex?: number;
  notes: ReadingNote[];
  savedVocabWords: Set<string>;
  isBookSaved: boolean;
  prefs: ReaderPreferences;
  onUpdatePrefs: (patch: Partial<ReaderPreferences>) => void;
  onOpenSettings: () => void;
  onBack: () => void;
  onOpenAudio: (chapterIndex: number) => void;
  onUpdateProgress: (chapterIndex: number, totalChapters: number) => void;
  onToggleSaveBook: () => void;
  onAddNote: (payload: {
    bookId: string;
    bookTitle: string;
    chapterIndex: number;
    chapterTitle: string;
    paragraphIndex: number;
    selectedText: string;
    noteText: string;
    color: HighlightColor;
  }) => Promise<ReadingNote>;
  onUpdateNote: (noteId: string, patch: { noteText?: string; color?: HighlightColor }) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onSaveVocab: (payload: {
    word: string;
    phonetic?: string;
    partOfSpeech?: string;
    definition: string;
    example?: string;
    bookId?: string;
    bookTitle?: string;
  }) => Promise<unknown>;
}

const HIGHLIGHT_CLASSES: Record<HighlightColor, { bg: string; swatch: string; label: string }> = {
  amber: { bg: 'bg-amber-200/80 dark:bg-amber-500/35 text-inherit', swatch: 'bg-amber-300', label: 'Gold' },
  sage: { bg: 'bg-emerald-200/75 dark:bg-emerald-500/35 text-inherit', swatch: 'bg-emerald-300', label: 'Sage' },
  sky: { bg: 'bg-sky-200/80 dark:bg-sky-500/35 text-inherit', swatch: 'bg-sky-300', label: 'Sky' },
  rose: { bg: 'bg-rose-200/75 dark:bg-rose-500/35 text-inherit', swatch: 'bg-rose-300', label: 'Rose' },
};

const FULLSCREEN_SURFACE_STYLES: Record<ReaderTheme, string> = {
  light: 'bg-[#E9E4DA] text-[#1E1B18]',
  sepia: 'bg-[#E5D9C3] text-[#2D2419]',
  sage: 'bg-[#D2DEC9] text-[#1F2C20]',
  dark: 'bg-[#0E0D0B] text-[#EAE4DC]',
  oled: 'bg-black text-[#D7D2CA]',
};

const PDF_SHEET_STYLES: Record<ReaderTheme, string> = {
  light: 'bg-[#FFFEFB] text-[#1E1B18] border-[#DFD8CA]',
  sepia: 'bg-[#F8F1E3] text-[#2D2419] border-[#DCCDB4]',
  sage: 'bg-[#EEF4EB] text-[#1F2C20] border-[#C1D0BB]',
  dark: 'bg-[#191714] text-[#EAE4DC] border-[#2E2924]',
  oled: 'bg-[#050505] text-[#D7D2CA] border-[#222222]',
};

const FULLSCREEN_HUD_STYLES: Record<ReaderTheme, string> = {
  light: 'bg-white/95 border-[#E6E0D4] text-[#1E1B18]',
  sepia: 'bg-[#EFE4D0]/95 border-[#D8C9AE] text-[#2D2419]',
  sage: 'bg-[#DCE6D8]/95 border-[#BACAB5] text-[#1F2C20]',
  dark: 'bg-[#1B1815]/95 border-[#342F28] text-[#FAF8F4]',
  oled: 'bg-[#0A0A0A]/95 border-[#262626] text-[#EAE4DC]',
};

const SIDE_PADDING_CLASSES: Record<ReaderSidePadding, string> = {
  compact: 'px-3 py-4 sm:px-6 sm:py-8',
  normal: 'px-5 py-6 sm:px-10 sm:py-10 md:px-12 md:py-12',
  generous: 'px-8 py-7 sm:px-16 sm:py-12 md:px-20 md:py-14',
};

const FONT_CLASSES: Record<ReaderFont, string> = {
  lora: 'font-book',
  fraunces: 'font-display',
  merriweather: 'font-merriweather',
  garamond: 'font-garamond',
  sans: 'font-ui',
};

const PAGE_WIDTH_CLASSES: Record<ReaderPageWidth, string> = {
  narrow: 'max-w-[56ch]',
  classic: 'max-w-[68ch]',
  wide: 'max-w-[82ch]',
};

const TRANSLATION_LANGS: { id: TranslationLanguage; label: string; rtl?: boolean }[] = [
  { id: 'ar', label: 'العربية', rtl: true },
  { id: 'darija', label: 'الدارجة', rtl: true },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'es', label: 'Español' },
];

export function BookReaderView({
  book,
  initialChapterIndex = 0,
  notes,
  savedVocabWords,
  isBookSaved,
  prefs,
  onUpdatePrefs,
  onOpenSettings,
  onBack,
  onOpenAudio,
  onUpdateProgress,
  onToggleSaveBook,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
  onSaveVocab,
}: BookReaderViewProps) {
  const [textData, setTextData] = useState<BookTextData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chapterIdx, setChapterIdx] = useState(initialChapterIndex);
  const [subPage, setSubPage] = useState(0);

  // Panels & Marker Mode
  const [showChapters, setShowChapters] = useState(false);
  const [showNotesDrawer, setShowNotesDrawer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [highlightPen, setHighlightPen] = useState<HighlightColor | null>(null);
  const [focusedParagraphIdx, setFocusedParagraphIdx] = useState<number | null>(null);

  // Live Karaoke Read-Along State
  const [readAlongActive, setReadAlongActive] = useState(false);
  const [readAlongPaused, setReadAlongPaused] = useState(false);
  const [readAlongBlockIdx, setReadAlongBlockIdx] = useState<number | null>(null);
  const [readAlongWordRange, setReadAlongWordRange] = useState<{ start: number; end: number } | null>(null);
  const [readAlongColor, setReadAlongColor] = useState<HighlightColor>('amber');
  const [readAlongRate, setReadAlongRate] = useState<number>(prefs.speechRate || 0.95);
  const [readAlongVoiceLabel, setReadAlongVoiceLabel] = useState<string>('EN Voice');
  const readAlongActiveRef = useRef(false);
  const readAlongPausedRef = useRef(false);
  const readAlongBlockRef = useRef<number | null>(null);
  const readAlongRateRef = useRef<number>(prefs.speechRate || 0.95);
  const readAlongParaRefs = useRef<Map<number, HTMLElement>>(new Map());
  const pendingAutoReadNextChapterRef = useRef(false);

  // Full-Screen Book Mode (hides all app chrome so only the book fills the phone screen)
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showFullscreenHud, setShowFullscreenHud] = useState(false);
  const [showFullscreenHint, setShowFullscreenHint] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const fullscreenScrollRef = useRef<HTMLDivElement>(null);
  const hintTimeoutRef = useRef<number | null>(null);

  // Word Definition & Translation State
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedParagraphCtx, setSelectedParagraphCtx] = useState<{ pIndex: number; text: string } | null>(null);
  const [definition, setDefinition] = useState<WordDefinition | null>(null);
  const [loadingDef, setLoadingDef] = useState(false);
  const [defError, setDefError] = useState<string | null>(null);
  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);

  // Inline Color & Note Editor for the currently tapped word
  const [wordColor, setWordColor] = useState<HighlightColor>('amber');
  const [wordNoteText, setWordNoteText] = useState('');
  const [editingWordNoteId, setEditingWordNoteId] = useState<string | null>(null);
  const [wordNoteSaved, setWordNoteSaved] = useState(false);

  const isArabicBook = book.languages.includes('ar');

  // Translation State (supports both single word and selected passage)
  const [translateTargetText, setTranslateTargetText] = useState<string | null>(null);
  const [targetLang, setTargetLang] = useState<TranslationLanguage>(() =>
    isArabicBook && (prefs.defaultTranslateLang === 'ar' || prefs.defaultTranslateLang === 'darija')
      ? 'en'
      : prefs.defaultTranslateLang || 'darija'
  );
  const [translation, setTranslation] = useState<TranslationResult | null>(null);
  const [loadingTrans, setLoadingTrans] = useState(false);
  const [transError, setTransError] = useState<string | null>(null);

  useEffect(() => {
    if (isArabicBook && (prefs.defaultTranslateLang === 'ar' || prefs.defaultTranslateLang === 'darija')) {
      setTargetLang('en');
    } else {
      setTargetLang(prefs.defaultTranslateLang);
    }
  }, [prefs.defaultTranslateLang, isArabicBook]);

  // Passage Selection & Note Composer State
  const [selectionDraft, setSelectionDraft] = useState<{
    text: string;
    paragraphIndex: number;
    paragraphText: string;
  } | null>(null);
  const [noteComposer, setNoteComposer] = useState<{
    paragraphIndex: number;
    selectedText: string;
    noteText: string;
    color: HighlightColor;
    editingNoteId?: string;
  } | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const readerTopRef = useRef<HTMLDivElement>(null);
  const translateAbortRef = useRef<AbortController | null>(null);
  const autoSavedWordsRef = useRef<Set<string>>(new Set());

  // Load full real book text (or localStorage text for user-imported books)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    if (isLocalBookId(book.id)) {
      const localData = loadCustomBookText(book.id);
      if (!localData) {
        setError('This imported book was not found on this device. Please import it again from My Library.');
      } else {
        setTextData(localData);
        const safeIdx = Math.min(Math.max(0, initialChapterIndex), Math.max(0, localData.chapters.length - 1));
        setChapterIdx(safeIdx);
        setSubPage(0);
        onUpdateProgress(safeIdx, localData.chapters.length);
      }
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    fetch(`/api/books/${book.id}/text`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Could not load this book.');
        }
        return (await res.json()) as BookTextData;
      })
      .then((data) => {
        if (!cancelled) {
          setTextData(data);
          const safeIdx = Math.min(Math.max(0, initialChapterIndex), Math.max(0, data.chapters.length - 1));
          setChapterIdx(safeIdx);
          setSubPage(0);
          onUpdateProgress(safeIdx, data.chapters.length);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load book text.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [book.id]);

  // Manage native Fullscreen API, body scroll lock, and Escape key when reading full-screen
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showChapters || showNotesDrawer || showSettings || noteComposer || selectedWord) {
          return;
        }
        setIsFullscreen(false);
        setShowFullscreenHud(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } else if (e.key === 'ArrowRight') {
        goToSubPage(subPage + 1);
      } else if (e.key === 'ArrowLeft') {
        goToSubPage(subPage - 1);
      }
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // Keep CSS full-screen only if user didn't explicitly exit browser fullscreen on desktop
        setShowFullscreenHud(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen, showChapters, showNotesDrawer, showSettings, noteComposer, selectedWord, subPage]);

  useEffect(() => {
    return () => {
      if (hintTimeoutRef.current) window.clearTimeout(hintTimeoutRef.current);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, []);

  const enterFullscreen = () => {
    setShowChapters(false);
    setShowNotesDrawer(false);
    setShowSettings(false);
    setSelectionDraft(null);
    setIsFullscreen(true);
    setShowFullscreenHud(false);
    setShowFullscreenHint(true);
    if (hintTimeoutRef.current) window.clearTimeout(hintTimeoutRef.current);
    hintTimeoutRef.current = window.setTimeout(() => {
      setShowFullscreenHint(false);
    }, 2400);
    // Request native browser fullscreen when supported (gracefully skipped on iOS Safari / iframes)
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    } else if (el.webkitRequestFullscreen) {
      try {
        el.webkitRequestFullscreen();
      } catch {
        // Fallback CSS fullscreen already active
      }
    }
  };

  const exitFullscreen = () => {
    setIsFullscreen(false);
    setShowFullscreenHud(false);
    setShowFullscreenHint(false);
    if (hintTimeoutRef.current) window.clearTimeout(hintTimeoutRef.current);
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement && doc.exitFullscreen) {
      doc.exitFullscreen().catch(() => {});
    } else if (doc.webkitExitFullscreen) {
      try {
        doc.webkitExitFullscreen();
      } catch {
        // Ignore
      }
    }
  };

  const handleFullscreenTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  };

  const handleFullscreenTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const dt = Date.now() - start.time;
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel.length > 0) return;
    // Horizontal swipe to flip pages naturally
    if (dt < 450 && Math.abs(dx) > 65 && Math.abs(dy) < 48) {
      if (isArabicBook) {
        if (dx > 0) goToSubPage(safeSubPage + 1);
        else goToSubPage(safeSubPage - 1);
      } else {
        if (dx < 0) goToSubPage(safeSubPage + 1);
        else goToSubPage(safeSubPage - 1);
      }
    }
  };

  const handleFullscreenSurfaceClick = () => {
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel.length > 0) return;
    setShowFullscreenHud((prev) => !prev);
  };

  const isScrollMode = prefs.readingMode === 'scroll';
  const perPage = Math.max(4, prefs.paragraphsPerPage || 10);
  const currentChapter = textData?.chapters[chapterIdx];
  const displayChapterTitle = useMemo(
    () => (currentChapter ? cleanChapterTitle(currentChapter.title) : ''),
    [currentChapter?.title]
  );
  const formattedChapterBlocks = useMemo(
    () =>
      currentChapter
        ? formatChapterParagraphs(currentChapter.paragraphs, currentChapter.title)
        : [],
    [currentChapter]
  );
  const totalSubPages = currentChapter
    ? isScrollMode
      ? 1
      : Math.max(1, Math.ceil(formattedChapterBlocks.length / perPage))
    : 1;
  const safeSubPage = isScrollMode ? 0 : Math.min(subPage, totalSubPages - 1);
  const pageStartIdx = isScrollMode ? 0 : safeSubPage * perPage;
  const visibleBlocks = currentChapter
    ? isScrollMode
      ? formattedChapterBlocks
      : formattedChapterBlocks.slice(pageStartIdx, pageStartIdx + perPage)
    : [];
  const dimOverlayOpacity = Math.max(0, Math.min(0.6, ((100 - (prefs.brightness ?? 100)) / 100) * 0.72));
  const warmthOverlayOpacity = Math.max(0, Math.min(0.32, ((prefs.warmth ?? 0) / 100) * 0.6));
  const sidePaddingClass = SIDE_PADDING_CLASSES[prefs.sidePadding || 'normal'];
  const isDarkTheme = prefs.theme === 'dark' || prefs.theme === 'oled';

  const bookNotes = useMemo(
    () => notes.filter((n) => n.bookId === book.id),
    [notes, book.id]
  );

  const chapterNotesByParagraph = useMemo(() => {
    const map = new Map<number, ReadingNote[]>();
    for (const n of bookNotes) {
      if (n.chapterIndex === chapterIdx) {
        if (!map.has(n.paragraphIndex)) map.set(n.paragraphIndex, []);
        map.get(n.paragraphIndex)!.push(n);
      }
    }
    return map;
  }, [bookNotes, chapterIdx]);

  const goToChapter = (idx: number, targetParagraphIndex = 0) => {
    if (!textData) return;
    const bounded = Math.max(0, Math.min(textData.chapters.length - 1, idx));
    const targetChapter = textData.chapters[bounded];
    const maxPageForTarget = targetChapter
      ? Math.max(0, Math.ceil(targetChapter.paragraphs.length / perPage) - 1)
      : 0;
    const computedPage = Math.min(
      maxPageForTarget,
      Math.floor(Math.max(0, targetParagraphIndex) / perPage)
    );
    setChapterIdx(bounded);
    setSubPage(computedPage);
    setSelectionDraft(null);
    setShowChapters(false);
    onUpdateProgress(bounded, textData.chapters.length);
    if (isFullscreen) {
      fullscreenScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      readerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const goToSubPage = (nextSubPage: number) => {
    if (!textData) return;
    if (nextSubPage >= 0 && nextSubPage < totalSubPages) {
      setSubPage(nextSubPage);
      setSelectionDraft(null);
      if (isFullscreen) {
        fullscreenScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        readerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    if (nextSubPage < 0 && chapterIdx > 0) {
      const prevChapter = textData.chapters[chapterIdx - 1];
      const prevLastParagraph = Math.max(0, (prevChapter?.paragraphs.length || 1) - 1);
      goToChapter(chapterIdx - 1, prevLastParagraph);
      return;
    }
    if (nextSubPage >= totalSubPages && chapterIdx < textData.chapters.length - 1) {
      goToChapter(chapterIdx + 1, 0);
    }
  };

  const runTranslate = async (text: string, lang: TranslationLanguage, contextSentence?: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranslateTargetText(clean);
    setTargetLang(lang);
    setTransError(null);

    const maybeAutoSaveTranslatedWord = (result: TranslationResult) => {
      if (clean.includes(' ') || clean.length < 2 || clean.length > 32) return;
      const cleanedWord = clean.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}'-]+$/gu, '');
      const key = cleanedWord.toLowerCase();
      if (!key || key.length < 2 || !result.translatedText?.trim()) return;
      if (savedVocabWords.has(key) || autoSavedWordsRef.current.has(key)) return;
      autoSavedWordsRef.current.add(key);
      void onSaveVocab({
        word: cleanedWord,
        definition: result.translatedText.trim(),
        example: contextSentence ? contextSentence.slice(0, 260) : undefined,
        bookId: book.id,
        bookTitle: book.title,
      })
        .then(() => {
          setJustSavedWord(key);
        })
        .catch(() => {
          autoSavedWordsRef.current.delete(key);
        });
    };

    const instantHit = getCachedTranslation(clean, lang);
    if (instantHit) {
      setTranslation(instantHit);
      setLoadingTrans(false);
      maybeAutoSaveTranslatedWord(instantHit);
      return;
    }

    translateAbortRef.current?.abort();
    const controller = new AbortController();
    translateAbortRef.current = controller;

    setLoadingTrans(true);
    setTranslation(null);

    try {
      const data = await fetchTranslationFast({
        text: clean,
        targetLang: lang,
        context: contextSentence || '',
        signal: controller.signal,
      });
      if (translateAbortRef.current === controller) {
        setTranslation(data);
        maybeAutoSaveTranslatedWord(data);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (translateAbortRef.current === controller) {
        setTransError(err instanceof Error ? err.message : 'Translation failed.');
      }
    } finally {
      if (translateAbortRef.current === controller) {
        setLoadingTrans(false);
      }
    }
  };

  const lookupWord = async (raw: string, paragraphIdx?: number, paragraphText?: string) => {
    const clean = raw.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}'-]+$/gu, '');
    if (!clean || clean.length < 2) return;

    const isArabicWord = /[\u0600-\u06FF]/.test(clean);
    const autoTargetLang: TranslationLanguage =
      isArabicWord && (targetLang === 'ar' || targetLang === 'darija') ? 'en' : targetLang;

    setSelectedWord(clean);
    if (typeof paragraphIdx === 'number' && paragraphText) {
      setSelectedParagraphCtx({ pIndex: paragraphIdx, text: paragraphText });
    }
    const existingNote =
      typeof paragraphIdx === 'number'
        ? bookNotes.find(
            (n) =>
              n.chapterIndex === chapterIdx &&
              n.paragraphIndex === paragraphIdx &&
              n.selectedText.trim().toLowerCase() === clean.toLowerCase()
          )
        : undefined;
    setEditingWordNoteId(existingNote?.id ?? null);
    setWordColor(existingNote?.color ?? 'amber');
    setWordNoteText(existingNote?.noteText ?? '');
    setWordNoteSaved(false);

    setDefinition(null);
    setDefError(null);
    setTranslateTargetText(clean);
    setTranslation(null);
    setTransError(null);

    // Speak single word clearly on tap when Read-Along is not actively reading
    if (!readAlongActiveRef.current || readAlongPausedRef.current) {
      speakWord(clean);
    }

    if (prefs.autoTranslateOnTap !== false || isArabicWord) {
      void runTranslate(clean, autoTargetLang, paragraphText);
    }

    if (isArabicWord) {
      setLoadingDef(false);
      return;
    }

    setLoadingDef(true);
    try {
      const res = await fetch(`/api/define?word=${encodeURIComponent(clean)}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `No definition found for "${clean}".`);
      }
      const data = (await res.json()) as WordDefinition;
      setDefinition(data);
    } catch (err) {
      setDefError(err instanceof Error ? err.message : 'Unable to fetch definition.');
    } finally {
      setLoadingDef(false);
    }
  };

  const playWordAudio = (word: string, audioUrl?: string) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.playbackRate = prefs.speechRate || 1;
      audio.play().catch(() => speakWord(word));
    } else {
      speakWord(word);
    }
  };

  const speakWord = (word: string) => {
    const isAr = /[\u0600-\u06FF]/.test(word);
    if (isAr) {
      void playArabicTtsAudio(word, { rate: prefs.speechRate || 0.95 });
      return;
    }
    stopArabicTts();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      applyClearVoice(u, 'en');
      u.rate = prefs.speechRate || 1;
      window.speechSynthesis.speak(u);
    }
  };

  // Sync Read-Along refs & stop speech cleanly on unmount
  useEffect(() => {
    readAlongRateRef.current = readAlongRate;
  }, [readAlongRate]);

  useEffect(() => {
    const updateLabel = () => {
      setReadAlongVoiceLabel(getShortVoiceLabel(isArabicBook ? 'ar' : 'en'));
    };
    updateLabel();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', updateLabel);
    }
    return () => {
      stopArabicTts();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', updateLabel);
        window.speechSynthesis.cancel();
      }
      readAlongActiveRef.current = false;
      readAlongPausedRef.current = false;
    };
  }, [isArabicBook]);

  const stopReadAlong = () => {
    stopArabicTts();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    readAlongActiveRef.current = false;
    readAlongPausedRef.current = false;
    readAlongBlockRef.current = null;
    pendingAutoReadNextChapterRef.current = false;
    setReadAlongActive(false);
    setReadAlongPaused(false);
    setReadAlongBlockIdx(null);
    setReadAlongWordRange(null);
  };

  const speakBlockAt = (blockIdx: number) => {
    if (typeof window === 'undefined' || !currentChapter) return;

    // Skip decorative dividers automatically
    let targetIdx = blockIdx;
    while (
      targetIdx < formattedChapterBlocks.length &&
      formattedChapterBlocks[targetIdx]?.kind === 'divider'
    ) {
      targetIdx += 1;
    }

    if (targetIdx >= formattedChapterBlocks.length) {
      // Advance automatically to the next chapter if available
      if (textData && chapterIdx + 1 < textData.chapters.length) {
        pendingAutoReadNextChapterRef.current = true;
        goToChapter(chapterIdx + 1, 0);
      } else {
        stopReadAlong();
      }
      return;
    }

    const targetBlock = formattedChapterBlocks[targetIdx];
    const spokenText = targetBlock.text;
    const blockLang = detectTextLang(spokenText, isArabicBook ? 'ar' : 'en');

    // Ensure the page showing this block is visible
    if (!isScrollMode) {
      const targetPage = Math.floor(targetIdx / perPage);
      if (targetPage !== safeSubPage) {
        setSubPage(targetPage);
      }
    }

    stopArabicTts();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    readAlongActiveRef.current = true;
    readAlongPausedRef.current = false;
    readAlongBlockRef.current = targetIdx;
    setReadAlongActive(true);
    setReadAlongPaused(false);
    setReadAlongBlockIdx(targetIdx);
    setReadAlongWordRange(null);

    // Smoothly bring active paragraph into center view
    window.setTimeout(() => {
      const el = readAlongParaRefs.current.get(targetBlock.originalIndex);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);

    // Use crystal-clear Studio Arabic Voice with synchronized word highlighting
    if (blockLang === 'ar') {
      setReadAlongVoiceLabel('AR · Studio');
      void playArabicTtsAudio(spokenText, {
        rate: readAlongRateRef.current || 0.95,
        onWordRange: (range) => {
          if (!readAlongActiveRef.current || readAlongBlockRef.current !== targetIdx) return;
          setReadAlongWordRange(range);
        },
        onEnd: () => {
          if (readAlongActiveRef.current && !readAlongPausedRef.current && readAlongBlockRef.current === targetIdx) {
            setReadAlongWordRange(null);
            speakBlockAt(targetIdx + 1);
          }
        },
        onError: () => {
          if (readAlongActiveRef.current && readAlongBlockRef.current === targetIdx) {
            setReadAlongPaused(true);
            readAlongPausedRef.current = true;
            setReadAlongWordRange(null);
          }
        },
      });
      return;
    }

    if (!('speechSynthesis' in window)) return;
    const utterance = new SpeechSynthesisUtterance(spokenText);
    const chosenVoice = applyClearVoice(utterance, 'en');
    if (chosenVoice) {
      setReadAlongVoiceLabel(getShortVoiceLabel('en'));
    }
    utterance.rate = readAlongRateRef.current || 0.95;

    utterance.onboundary = (event) => {
      if (!readAlongActiveRef.current || readAlongBlockRef.current !== targetIdx) return;
      if (event.name === 'word' || event.charIndex >= 0) {
        const start = event.charIndex;
        let len = typeof event.charLength === 'number' && event.charLength > 0 ? event.charLength : 0;
        if (!len) {
          const rest = spokenText.slice(start);
          const m = rest.match(/^[\p{L}\p{N}'’-]+/u);
          len = m ? m[0].length : 0;
        }
        if (len > 0) {
          setReadAlongWordRange({ start, end: Math.min(spokenText.length, start + len) });
        }
      }
    };

    utterance.onend = () => {
      if (readAlongActiveRef.current && !readAlongPausedRef.current && readAlongBlockRef.current === targetIdx) {
        setReadAlongWordRange(null);
        speakBlockAt(targetIdx + 1);
      }
    };

    utterance.onerror = (event) => {
      if (event.error === 'canceled' || event.error === 'interrupted') return;
      if (readAlongActiveRef.current && readAlongBlockRef.current === targetIdx) {
        setReadAlongPaused(true);
        readAlongPausedRef.current = true;
        setReadAlongWordRange(null);
      }
    };

    window.speechSynthesis.speak(utterance);
  };

  // Auto-resume Read-Along at paragraph 0 when automatically advancing to the next chapter
  useEffect(() => {
    if (pendingAutoReadNextChapterRef.current && formattedChapterBlocks.length > 0 && readAlongActiveRef.current) {
      pendingAutoReadNextChapterRef.current = false;
      const t = window.setTimeout(() => speakBlockAt(0), 180);
      return () => window.clearTimeout(t);
    }
  }, [chapterIdx, formattedChapterBlocks.length]);

  const toggleReadAlong = () => {
    if (!currentChapter) return;
    if (!readAlongActive) {
      const startIdx = isScrollMode ? 0 : safeSubPage * perPage;
      speakBlockAt(startIdx);
      return;
    }
    if (readAlongPaused) {
      const resumeIdx = readAlongBlockRef.current ?? (isScrollMode ? 0 : safeSubPage * perPage);
      speakBlockAt(resumeIdx);
    } else {
      stopArabicTts();
      window.speechSynthesis?.cancel();
      readAlongPausedRef.current = true;
      setReadAlongPaused(true);
      setReadAlongWordRange(null);
    }
  };

  const stepReadAlong = (delta: number) => {
    if (!currentChapter) return;
    const base = readAlongBlockRef.current ?? (isScrollMode ? 0 : safeSubPage * perPage);
    let nextIdx = Math.max(0, Math.min(formattedChapterBlocks.length - 1, base + delta));
    if (delta < 0) {
      while (nextIdx > 0 && formattedChapterBlocks[nextIdx]?.kind === 'divider') {
        nextIdx -= 1;
      }
    }
    speakBlockAt(nextIdx);
  };

  const cycleReadAlongRate = () => {
    const rates = [0.75, 0.9, 1, 1.2, 1.4];
    const currentPos = rates.findIndex((r) => Math.abs(r - readAlongRate) < 0.05);
    const nextRate = rates[(currentPos + 1) % rates.length];
    setReadAlongRate(nextRate);
    readAlongRateRef.current = nextRate;
    if (readAlongActive && !readAlongPaused && readAlongBlockRef.current !== null) {
      speakBlockAt(readAlongBlockRef.current);
    }
  };

  const handleParagraphMouseUp = async (paragraphIndex: number, paragraphText: string) => {
    const sel = window.getSelection();
    const selectedText = sel?.toString().trim() || '';
    if (selectedText.length > 0 && selectedText.includes(' ')) {
      // If Highlighter Pen mode is active, color immediately on drag-release!
      if (highlightPen && currentChapter) {
        await onAddNote({
          bookId: book.id,
          bookTitle: book.title,
          chapterIndex: chapterIdx,
          chapterTitle: currentChapter.title,
          paragraphIndex,
          selectedText: selectedText.slice(0, 1800),
          noteText: '',
          color: highlightPen,
        });
        window.getSelection()?.removeAllRanges();
        return;
      }
      setSelectionDraft({
        text: selectedText.slice(0, 1800),
        paragraphIndex,
        paragraphText,
      });
    }
  };

  const handleWordClick = async (
    wordToken: string,
    paragraphIndex: number,
    paragraphText: string,
    e: React.MouseEvent
  ) => {
    const sel = window.getSelection();
    if (sel && sel.toString().trim().includes(' ')) {
      return; // Drag selection handled by onMouseUp
    }
    e.stopPropagation();
    setSelectionDraft(null);
    const cleaned = wordToken.replace(/^[^\p{L}\p{M}]+|[^\p{L}\p{M}'-]+$/gu, '');
    if (cleaned.length < 2) return;

    // If Highlighter Pen mode is active, tapping a word highlights it right away!
    if (highlightPen && currentChapter) {
      e.stopPropagation();
      await onAddNote({
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: chapterIdx,
        chapterTitle: currentChapter.title,
        paragraphIndex,
        selectedText: cleaned,
        noteText: '',
        color: highlightPen,
      });
      return;
    }

    // Focus mode tracks active paragraph even when tap-to-define is off
    if (prefs.focusMode) {
      setFocusedParagraphIdx(paragraphIndex);
    }

    // Respect user comfort setting to pause word-tap popups while reading
    if (prefs.tapToDefine === false) {
      return;
    }

    e.stopPropagation();
    lookupWord(cleaned, paragraphIndex, paragraphText);
  };

  const quickHighlight = async (color: HighlightColor, customText?: string, customPIndex?: number) => {
    if (!currentChapter) return;
    const textToHighlight = customText || selectionDraft?.text;
    const pIndex = customPIndex ?? selectionDraft?.paragraphIndex ?? 0;
    if (!textToHighlight) return;

    setSavingNote(true);
    try {
      const saved = await onAddNote({
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: chapterIdx,
        chapterTitle: currentChapter.title,
        paragraphIndex: pIndex,
        selectedText: textToHighlight,
        noteText: '',
        color,
      });
      setEditingWordNoteId(saved.id);
      setWordColor(color);
      setWordNoteSaved(true);
      setSelectionDraft(null);
      window.getSelection()?.removeAllRanges();
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveWordColorAndNote = async () => {
    if (!currentChapter || !activeWordOrText) return;
    const pIndex = selectedParagraphCtx?.pIndex ?? 0;
    setSavingNote(true);
    try {
      if (editingWordNoteId) {
        await onUpdateNote(editingWordNoteId, {
          color: wordColor,
          noteText: wordNoteText.trim(),
        });
      } else {
        const created = await onAddNote({
          bookId: book.id,
          bookTitle: book.title,
          chapterIndex: chapterIdx,
          chapterTitle: currentChapter.title,
          paragraphIndex: pIndex,
          selectedText: activeWordOrText,
          noteText: wordNoteText.trim(),
          color: wordColor,
        });
        setEditingWordNoteId(created.id);
      }
      setWordNoteSaved(true);
    } finally {
      setSavingNote(false);
    }
  };

  const openNoteModalFromSelection = () => {
    if (!selectionDraft) return;
    setNoteComposer({
      paragraphIndex: selectionDraft.paragraphIndex,
      selectedText: selectionDraft.text,
      noteText: '',
      color: 'amber',
    });
    setSelectionDraft(null);
    window.getSelection()?.removeAllRanges();
  };

  const handleSaveComposerNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteComposer || !currentChapter) return;
    setSavingNote(true);
    try {
      if (noteComposer.editingNoteId) {
        await onUpdateNote(noteComposer.editingNoteId, {
          noteText: noteComposer.noteText,
          color: noteComposer.color,
        });
      } else {
        await onAddNote({
          bookId: book.id,
          bookTitle: book.title,
          chapterIndex: chapterIdx,
          chapterTitle: currentChapter.title,
          paragraphIndex: noteComposer.paragraphIndex,
          selectedText: noteComposer.selectedText,
          noteText: noteComposer.noteText,
          color: noteComposer.color,
        });
      }
      setNoteComposer(null);
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveVocabulary = async () => {
    const wordToSave = definition?.word || selectedWord;
    if (!wordToSave) return;
    const firstMeaning = definition?.meanings[0];
    const firstDef = firstMeaning?.definitions[0];
    const definitionText =
      firstDef?.definition ||
      (translation ? `${translation.translatedText}` : 'Saved from reading');
    await onSaveVocab({
      word: wordToSave,
      phonetic: definition?.phonetic,
      partOfSpeech: firstMeaning?.partOfSpeech,
      definition: translation
        ? `${definitionText} — (${translation.translatedText})`
        : definitionText,
      example: firstDef?.example,
      bookId: book.id,
      bookTitle: book.title,
    });
    setJustSavedWord(wordToSave.toLowerCase());
  };

  // Render interactive clickable words inside a plain text segment
  const renderInteractiveWords = (segmentText: string, pIndex: number, fullParagraph: string, keyPrefix: string) => {
    const tokens = segmentText.split(/(\s+)/);
    return tokens.map((tok, idx) => {
      if (/^\s+$/.test(tok)) return tok;
      return (
        <span
          key={`${keyPrefix}-${idx}`}
          onClick={(e) => handleWordClick(tok, pIndex, fullParagraph, e)}
          className={`rounded-sm transition-colors ${
            highlightPen
              ? 'cursor-pointer hover:bg-[#C48332]/30'
              : prefs.tapToDefine === false
                ? ''
                : 'cursor-pointer hover:bg-[#C48332]/20'
          }`}
        >
          {tok}
        </span>
      );
    });
  };

  // Exact substring span highlighter so single words AND multi-word passages color cleanly
  const renderParagraphWithHighlights = (
    text: string,
    pIndex: number,
    kind: FormattedBlockKind = 'prose',
    displayIdx = pIndex
  ) => {
    if (kind === 'divider') {
      return (
        <div
          key={pIndex}
          aria-hidden="true"
          className="my-7 sm:my-9 flex items-center justify-center gap-3 opacity-40 select-none"
        >
          <span className="h-px w-10 bg-current" />
          <span className="text-xs">✦</span>
          <span className="h-px w-10 bg-current" />
        </div>
      );
    }

    if (kind === 'heading') {
      return (
        <h2
          key={pIndex}
          dir={isArabicBook ? 'rtl' : 'ltr'}
          className={`mt-8 mb-4 text-center text-base sm:text-lg font-semibold tracking-wide opacity-90 ${
            isArabicBook ? 'font-arabic' : 'font-display'
          }`}
        >
          {cleanChapterTitle(text)}
        </h2>
      );
    }

    const pNotes = chapterNotesByParagraph.get(pIndex) || [];

    // Find exact non-overlapping highlight spans in this paragraph
    const spans: { start: number; end: number; note: ReadingNote }[] = [];
    for (const note of pNotes) {
      const target = note.selectedText.trim();
      if (!target) continue;
      let idx = text.indexOf(target);
      if (idx === -1) {
        idx = text.toLowerCase().indexOf(target.toLowerCase());
      }
      if (idx !== -1) {
        const end = idx + target.length;
        const overlaps = spans.some((s) => !(end <= s.start || idx >= s.end));
        if (!overlaps) {
          spans.push({ start: idx, end, note });
        }
      }
    }
    spans.sort((a, b) => a.start - b.start);

    const children: React.ReactNode[] = [];
    let cursor = 0;

    spans.forEach((span, i) => {
      if (span.start > cursor) {
        children.push(renderInteractiveWords(text.slice(cursor, span.start), pIndex, text, `seg-${i}`));
      }
      children.push(
        <mark
          key={`hl-${span.note.id}`}
          onClick={(e) => {
            e.stopPropagation();
            setNoteComposer({
              paragraphIndex: span.note.paragraphIndex,
              selectedText: span.note.selectedText,
              noteText: span.note.noteText || '',
              color: span.note.color,
              editingNoteId: span.note.id,
            });
          }}
          title={span.note.noteText ? `Note: ${span.note.noteText}` : 'Click to edit or remove highlight'}
          className={`${HIGHLIGHT_CLASSES[span.note.color].bg} rounded px-0.5 cursor-pointer transition-opacity hover:opacity-85`}
        >
          {text.slice(span.start, span.end)}
        </mark>
      );
      cursor = span.end;
    });

    if (cursor < text.length) {
      children.push(renderInteractiveWords(text.slice(cursor), pIndex, text, 'seg-end'));
    }

    const notesWithComments = pNotes.filter((n) => n.noteText && n.noteText.trim().length > 0);

    const isDimmedByFocus =
      Boolean(prefs.focusMode) &&
      focusedParagraphIdx !== null &&
      focusedParagraphIdx !== pIndex;

    const isFirstProseOfChapter = displayIdx === 0;
    const shouldIndent =
      kind === 'prose' &&
      !isFirstProseOfChapter &&
      (prefs.textAlign === 'justify' || !prefs.textAlign || prefs.textAlign === 'left') &&
      text.length > 90;

    const isSpokenParagraph =
      readAlongActive &&
      readAlongBlockIdx !== null &&
      formattedChapterBlocks[readAlongBlockIdx]?.originalIndex === pIndex;

    const activeParaBgClass: Record<HighlightColor, string> = {
      amber: 'bg-amber-200/40 dark:bg-amber-500/18 ring-1 ring-amber-400/50',
      sky: 'bg-sky-200/40 dark:bg-sky-500/18 ring-1 ring-sky-400/50',
      sage: 'bg-emerald-200/40 dark:bg-emerald-500/18 ring-1 ring-emerald-400/50',
      rose: 'bg-rose-200/40 dark:bg-rose-500/18 ring-1 ring-rose-400/50',
    };

    const activeWordPillClass: Record<HighlightColor, string> = {
      amber: 'bg-[#C48332] text-white',
      sky: 'bg-sky-600 text-white',
      sage: 'bg-emerald-600 text-white',
      rose: 'bg-rose-600 text-white',
    };

    const renderedParagraphContent =
      isSpokenParagraph && readAlongWordRange && readAlongWordRange.end > readAlongWordRange.start ? (
        <>
          {text.slice(0, readAlongWordRange.start)}
          <mark
            className={`${activeWordPillClass[readAlongColor]} rounded px-0.5 transition-colors`}
          >
            {text.slice(readAlongWordRange.start, readAlongWordRange.end)}
          </mark>
          {text.slice(readAlongWordRange.end)}
        </>
      ) : (
        children
      );

    const targetBlockIdx = formattedChapterBlocks.findIndex((b) => b.originalIndex === pIndex);

    return (
      <div
        key={pIndex}
        ref={(el) => {
          if (el) readAlongParaRefs.current.set(pIndex, el);
          else readAlongParaRefs.current.delete(pIndex);
        }}
        onClick={() => {
          if (prefs.focusMode) setFocusedParagraphIdx(pIndex);
        }}
        className={`group/para relative transition-all duration-200 ${
          isSpokenParagraph
            ? `${activeParaBgClass[readAlongColor]} rounded-xl px-3 -mx-3 py-1.5`
            : isDimmedByFocus
              ? 'opacity-35 hover:opacity-85'
              : 'opacity-100'
        }`}
      >
        {targetBlockIdx >= 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isSpokenParagraph && !readAlongPaused) {
                toggleReadAlong();
              } else {
                speakBlockAt(targetBlockIdx);
              }
            }}
            aria-label={
              isSpokenParagraph && !readAlongPaused
                ? 'Pause reading this paragraph'
                : 'Read from this paragraph'
            }
            title={
              isSpokenParagraph && !readAlongPaused
                ? 'Pause'
                : 'Read from here'
            }
            className={`absolute -top-1 ${
              isArabicBook ? 'left-0 sm:-left-8' : 'right-0 sm:-right-8'
            } sm:top-1 z-10 w-6 h-6 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              isSpokenParagraph
                ? 'bg-[#C48332] text-white opacity-100 shadow-sm'
                : isDarkTheme
                  ? 'bg-[#2C2721]/90 text-[#D8CFC2] opacity-45 sm:opacity-0 group-hover/para:opacity-100 hover:bg-[#C48332] hover:text-white'
                  : 'bg-[#F2EBE0]/90 text-[#7A6852] opacity-45 sm:opacity-0 group-hover/para:opacity-100 hover:bg-[#C48332] hover:text-white'
            }`}
          >
            {isSpokenParagraph && !readAlongPaused ? (
              <Pause className="w-3 h-3 fill-current" />
            ) : (
              <Play className="w-3 h-3 fill-current ml-0.5" />
            )}
          </button>
        )}
        <p
          dir={isArabicBook ? 'rtl' : 'ltr'}
          onMouseUp={() => handleParagraphMouseUp(pIndex, text)}
          style={{
            fontSize: `${prefs.fontSize}px`,
            lineHeight: isArabicBook ? Math.max(1.9, prefs.lineHeight || 1.9) : prefs.lineHeight || 1.82,
            letterSpacing: `${prefs.letterSpacing ?? 0}em`,
            marginBottom: isSpokenParagraph
              ? '4px'
              : `${shouldIndent ? Math.max(10, (prefs.paragraphSpacing ?? 18) - 4) : prefs.paragraphSpacing ?? 18}px`,
            textAlign: isArabicBook && (!prefs.textAlign || prefs.textAlign === 'left') ? 'right' : prefs.textAlign || 'justify',
            textIndent: shouldIndent && !isArabicBook ? '1.6em' : undefined,
          }}
          className={`${isArabicBook ? 'font-arabic' : FONT_CLASSES[prefs.font]} ${
            prefs.showDropCap && isFirstProseOfChapter && !isArabicBook ? 'reader-dropcap' : ''
          }`}
        >
          {renderedParagraphContent}
        </p>

        {notesWithComments.length > 0 && (
          <div className="mb-6 space-y-2">
            {notesWithComments.map((note) => (
              <div
                key={note.id}
                onClick={() =>
                  setNoteComposer({
                    paragraphIndex: note.paragraphIndex,
                    selectedText: note.selectedText,
                    noteText: note.noteText || '',
                    color: note.color,
                    editingNoteId: note.id,
                  })
                }
                className={`cursor-pointer rounded-xl px-4 py-3 border text-xs transition-colors ${
                  isDarkTheme
                    ? 'bg-[#231F1B] border-[#38322B] text-[#E5DDD3]'
                    : 'bg-[#FAF8F4] border-[#E6E0D4] text-[#4A453F]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${HIGHLIGHT_CLASSES[note.color].swatch}`} />
                    <span className="font-semibold truncate">
                      “{note.selectedText.slice(0, 70)}
                      {note.selectedText.length > 70 ? '…' : ''}”
                    </span>
                  </div>
                  <span className="text-[11px] text-[#A86D24] dark:text-[#E2A856] shrink-0">Edit Note</span>
                </div>
                <p className="text-xs leading-relaxed opacity-90 pl-4">{note.noteText}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const progressPercent = textData
    ? Math.round(((chapterIdx + 1) / Math.max(1, textData.chapters.length)) * 100)
    : 0;

  const activeWordOrText = selectedWord || translateTargetText;
  const isRtlLang = targetLang === 'ar' || targetLang === 'darija';

  const fullscreenSurfaceClass = FULLSCREEN_SURFACE_STYLES[prefs.theme];
  const fullscreenHudClass = FULLSCREEN_HUD_STYLES[prefs.theme];

  return (
    <div ref={readerTopRef} className={isFullscreen ? '' : 'pb-20'}>
      {/* Pure Full-Screen Book Mode (hides everything except the book text) */}
      {isFullscreen && (
        <div
          ref={fullscreenScrollRef}
          onTouchStart={handleFullscreenTouchStart}
          onTouchEnd={handleFullscreenTouchEnd}
          onClick={handleFullscreenSurfaceClick}
          className={`fixed inset-0 z-50 overflow-y-auto overscroll-contain transition-colors ${fullscreenSurfaceClass}`}
        >
          {/* Floating Top Controls (only visible when user taps the page/top edge) */}
          {showFullscreenHud && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`fixed top-0 left-0 right-0 z-[55] border-b backdrop-blur-md pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 px-3 sm:px-6 shadow-sm ${fullscreenHudClass}`}
            >
              <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={exitFullscreen}
                  aria-label="Exit full screen"
                  className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:px-3 rounded-xl border border-current/15 hover:border-[#C48332] flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer shrink-0"
                >
                  <Minimize2 className="w-4 h-4 text-[#C48332]" />
                  <span className="hidden sm:inline">Exit</span>
                </button>

                <p dir="auto" className="font-display font-semibold text-xs sm:text-sm truncate min-w-0 flex-1 text-center">
                  {book.title}
                </p>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={toggleReadAlong}
                    aria-label="Read Along with live highlight"
                    title="Read Along (Clear Voice)"
                    className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:px-2.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${
                      readAlongActive && !readAlongPaused
                        ? 'bg-[#C48332] border-[#C48332] text-white'
                        : 'border-current/15'
                    }`}
                  >
                    {readAlongActive && !readAlongPaused ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    <span className="hidden sm:inline">Read Along</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHighlightPen((prev) => (prev ? null : 'amber'))}
                    aria-label="Toggle Highlight Pen"
                    className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${
                      highlightPen ? 'bg-[#C48332] border-[#C48332] text-white' : 'border-current/15'
                    }`}
                  >
                    <Highlighter className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const order: ReaderTheme[] = ['light', 'sepia', 'sage', 'dark', 'oled'];
                      const nextTheme = order[(order.indexOf(prefs.theme) + 1) % order.length];
                      onUpdatePrefs({ theme: nextTheme });
                    }}
                    aria-label="Switch reading theme"
                    className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-current/15 flex items-center justify-center cursor-pointer"
                  >
                    {isDarkTheme ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFullscreenHud(false);
                      setShowChapters(true);
                    }}
                    aria-label="Open chapters"
                    className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-current/15 flex items-center justify-center cursor-pointer"
                  >
                    <List className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFullscreenHud(false);
                      onOpenSettings();
                    }}
                    aria-label="Open reading settings"
                    className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-current/15 flex items-center justify-center cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {highlightPen && (
                <div className="max-w-3xl mx-auto mt-2 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setHighlightPen(col)}
                        aria-label={`Use ${HIGHLIGHT_CLASSES[col].label} highlighter`}
                        className={`w-6 h-6 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border-2 cursor-pointer ${
                          highlightPen === col ? 'border-[#C48332] scale-110' : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setHighlightPen(null)}
                    className="font-semibold text-[#C48332] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Brief Auto-Fading Hint on Enter */}
          {showFullscreenHint && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed top-[max(1rem,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[56] px-4 py-2 rounded-full bg-black/75 text-white text-[11px] font-medium whitespace-nowrap pointer-events-none shadow-lg"
            >
              Tap the page to show controls · Swipe to turn pages
            </div>
          )}

          {/* Non-blocking Eye-Comfort Warmth & Brightness Overlays */}
          {warmthOverlayOpacity > 0 && (
            <div
              className="pointer-events-none fixed inset-0 z-[52] bg-amber-400 mix-blend-multiply"
              style={{ opacity: warmthOverlayOpacity }}
            />
          )}
          {dimOverlayOpacity > 0 && (
            <div
              className="pointer-events-none fixed inset-0 z-[53] bg-black"
              style={{ opacity: dimOverlayOpacity }}
            />
          )}

          {/* PDF-Style Framed Book Page Content */}
          <div className="min-h-full flex flex-col justify-between sm:py-8 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-3 py-20">
                <Loader2 className="w-7 h-7 animate-spin text-[#C48332]" />
                <p className="font-display text-base font-semibold">Opening {book.title}...</p>
              </div>
            ) : error ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-20 px-4">
                <p className="text-sm opacity-80">{error}</p>
                <button
                  type="button"
                  onClick={exitFullscreen}
                  className="px-5 py-2.5 rounded-xl bg-[#C48332] text-white text-xs font-semibold cursor-pointer"
                >
                  Exit Full Screen
                </button>
              </div>
            ) : currentChapter ? (
              <div
                className={`w-full max-w-[820px] mx-auto flex-1 flex flex-col justify-between border-y sm:border sm:rounded-md sm:shadow-[0_16px_50px_-18px_rgba(0,0,0,0.35),0_2px_8px_rgba(0,0,0,0.08)] ${PDF_SHEET_STYLES[prefs.theme]} ${sidePaddingClass}`}
              >
                <div>
                  {/* Quiet PDF Running Header */}
                  <div
                    dir={isArabicBook ? 'rtl' : 'ltr'}
                    className="flex items-center justify-between gap-4 pb-3 mb-6 border-b border-current/10 text-[11px] opacity-45 select-none"
                  >
                    <span className={`truncate ${isArabicBook ? 'font-arabic' : 'font-display italic'}`}>
                      {book.title}
                    </span>
                    <span className="truncate max-w-[45%] tabular-nums">
                      {displayChapterTitle}
                    </span>
                  </div>

                  <div className={`${PAGE_WIDTH_CLASSES[prefs.pageWidth || 'classic']} w-full mx-auto`}>
                    {safeSubPage === 0 && (
                      <header
                        dir={isArabicBook ? 'rtl' : 'ltr'}
                        className="text-center mt-2 mb-7 sm:mb-9 space-y-2"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C48332] tabular-nums">
                          {isArabicBook ? `الفصل ${chapterIdx + 1}` : `Chapter ${chapterIdx + 1}`}
                        </p>
                        <h1
                          className={`text-xl sm:text-3xl font-semibold leading-snug ${
                            isArabicBook ? 'font-arabic' : 'font-display'
                          }`}
                        >
                          {displayChapterTitle}
                        </h1>
                        <div aria-hidden="true" className="pt-1 flex items-center justify-center gap-2.5 opacity-35">
                          <span className="h-px w-8 bg-current" />
                          <span className="text-[10px]">✦</span>
                          <span className="h-px w-8 bg-current" />
                        </div>
                      </header>
                    )}

                    {visibleBlocks.map((block, idx) =>
                      renderParagraphWithHighlights(
                        block.text,
                        block.originalIndex,
                        block.kind,
                        pageStartIdx + idx
                      )
                    )}
                  </div>
                </div>

                {/* Quiet PDF Running Footer Page Number */}
                <div className="pt-8 mt-6 border-t border-current/10 flex items-center justify-center gap-3 text-[11px] opacity-50 tabular-nums select-none pointer-events-none">
                  <span>—</span>
                  <span>
                    {safeSubPage + 1} / {totalSubPages}
                  </span>
                  <span>·</span>
                  <span>{progressPercent}%</span>
                  <span>—</span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Floating Bottom Page Turner (only visible when user taps to reveal HUD) */}
          {showFullscreenHud && currentChapter && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`fixed bottom-0 left-0 right-0 z-[55] border-t backdrop-blur-md pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] px-4 sm:px-6 shadow-sm ${fullscreenHudClass}`}
            >
              <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={chapterIdx === 0 && safeSubPage === 0}
                  onClick={() => goToSubPage(safeSubPage - 1)}
                  className="min-h-[42px] px-3.5 rounded-xl border border-current/15 text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{safeSubPage > 0 ? 'Prev' : 'Prev Ch'}</span>
                </button>

                <span className="text-xs opacity-75 tabular-nums text-center">
                  Page {safeSubPage + 1}/{totalSubPages} · Ch {chapterIdx + 1}/{textData?.chapters.length}
                </span>

                <button
                  type="button"
                  disabled={
                    !textData ||
                    (chapterIdx >= textData.chapters.length - 1 && safeSubPage >= totalSubPages - 1)
                  }
                  onClick={() => goToSubPage(safeSubPage + 1)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                >
                  <span>{safeSubPage < totalSubPages - 1 ? 'Next' : 'Next Ch'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Reader Bar */}
      <div className="sticky top-0 z-30 backdrop-blur-md bg-[#FAF8F4]/92 dark:bg-[#181614]/92 border-b border-[#E6E0D4] dark:border-[#2E2924] -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 sm:py-3 mb-4 sm:mb-6">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Exit reader"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p dir="auto" className="font-display font-semibold text-xs sm:text-sm text-[#1E1B18] dark:text-[#FAF8F4] truncate">
                {book.title}
              </p>
              <p className="text-[10px] sm:text-xs text-[#6E675F] dark:text-[#A79E93] truncate tabular-nums">
                {currentChapter
                  ? `Ch ${chapterIdx + 1}/${textData?.chapters.length} · P${safeSubPage + 1}/${totalSubPages} · ${progressPercent}%`
                  : 'Loading book...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Quick Highlight Pen Toggle (also in mobile chapter strip for roomy header) */}
            <button
              type="button"
              onClick={() => setHighlightPen((prev) => (prev ? null : 'amber'))}
              title="Toggle Highlight Pen"
              aria-label="Toggle Highlight Pen"
              className={`hidden sm:flex min-h-[40px] sm:min-w-0 px-3 rounded-xl border text-xs font-semibold items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                highlightPen
                  ? 'bg-[#C48332] border-[#C48332] text-white'
                  : 'border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332]'
              }`}
            >
              <Highlighter className="w-4 h-4" />
              <span>{highlightPen ? 'Pen On' : 'Highlight'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowChapters(true)}
              title="Chapters"
              aria-label="Open chapters"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-0 px-1.5 sm:px-3 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">Chapters</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotesDrawer(true)}
              title="Notes & Highlights"
              aria-label="Open notes and highlights"
              className="hidden sm:flex min-h-[40px] px-3 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] text-xs font-semibold items-center gap-1 cursor-pointer tabular-nums"
            >
              <NotebookPen className="w-4 h-4 text-[#C48332]" />
              <span>Notes</span>
              <span>({bookNotes.length})</span>
            </button>

            <button
              type="button"
              onClick={toggleReadAlong}
              title="Read Along with live word highlighting"
              aria-label="Read Along with live highlight"
              className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-0 px-2 sm:px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                readAlongActive && !readAlongPaused
                  ? 'bg-[#C48332] border-[#C48332] text-white'
                  : 'border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332]'
              }`}
            >
              {readAlongActive && !readAlongPaused ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#C48332]" />
              )}
              <span className="hidden md:inline">
                {readAlongActive ? (readAlongPaused ? 'Paused' : 'Reading') : 'Read Along'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAudio(chapterIdx)}
              title="Open full audio player"
              aria-label="Listen to chapter"
              className="hidden lg:flex min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] items-center justify-center cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleSaveBook}
              title={isBookSaved ? 'Bookmarked' : 'Bookmark book'}
              aria-label={isBookSaved ? 'Bookmarked' : 'Bookmark book'}
              className={`hidden sm:flex min-h-[40px] min-w-[40px] rounded-xl border items-center justify-center cursor-pointer ${
                isBookSaved
                  ? 'bg-[#C48332] border-[#C48332] text-white'
                  : 'border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookSaved ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={enterFullscreen}
              title="Full Screen Book Mode"
              aria-label="Enter full screen book reading mode"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-0 px-2 sm:px-3 rounded-xl border border-[#C48332]/50 bg-[#FDF4E7] dark:bg-[#36291A] hover:border-[#C48332] text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
              <span className="hidden md:inline">Full Screen</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              title="Reader settings"
              aria-label="Typography and theme settings"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] flex items-center justify-center cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Highlight Pen Color Palette Strip (visible when Pen Mode is ON) */}
        {highlightPen && (
          <div className="max-w-5xl mx-auto mt-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FDF4E7] dark:bg-[#2B2318] border border-[#E6D3B3] dark:border-[#4A3B28] text-xs">
            <div className="flex items-center gap-2">
              <Highlighter className="w-3.5 h-3.5 text-[#A86D24] dark:text-[#E2A856]" />
              <span className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Highlight Pen Active:
              </span>
              <span className="text-[#6E675F] dark:text-[#A79E93] hidden sm:inline">
                Tap any word or drag across sentences to color them
              </span>
            </div>
            <div className="flex items-center gap-2">
              {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setHighlightPen(col)}
                  aria-label={`Use ${HIGHLIGHT_CLASSES[col].label} highlighter`}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                    highlightPen === col
                      ? 'border-[#C48332] bg-white dark:bg-[#1E1B18] text-[#1E1B18] dark:text-[#FAF8F4]'
                      : 'border-transparent text-[#6E675F]'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full ${HIGHLIGHT_CLASSES[col].swatch}`} />
                  <span>{HIGHLIGHT_CLASSES[col].label}</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setHighlightPen(null)}
                className="px-2 py-1 text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {/* Reading Depth Line */}
        <div className="max-w-5xl mx-auto mt-2.5 h-1 rounded-full bg-[#E6E0D4] dark:bg-[#2E2924] overflow-hidden">
          <div className="h-full bg-[#C48332] transition-all" style={{ width: `${progressPercent}%` }} />
        </div>
      </div>

      {/* Typography, Eye Comfort & Quick Controls Bar */}
      {showSettings && (
        <div className="max-w-4xl mx-auto mb-6 p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4]">
              Quick Comfort Controls
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  onOpenSettings();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#FDF4E7] dark:bg-[#36291A] text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
              >
                Full Comfort Studio
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="p-1 text-[#6E675F] hover:text-[#1E1B18] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">Paper Theme</p>
              <div className="grid grid-cols-5 gap-1">
                {(
                  [
                    { id: 'light', label: 'L' },
                    { id: 'sepia', label: 'S' },
                    { id: 'sage', label: 'G' },
                    { id: 'dark', label: 'D' },
                    { id: 'oled', label: 'O' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.id}
                    onClick={() => onUpdatePrefs({ theme: t.id })}
                    className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      prefs.theme === t.id
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#6E675F] dark:text-[#A79E93]">Text Size</span>
                <span className="font-semibold tabular-nums">{prefs.fontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={32}
                step={1}
                value={prefs.fontSize}
                onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#6E675F] dark:text-[#A79E93]">Brightness</span>
                <span className="font-semibold tabular-nums">{prefs.brightness ?? 100}%</span>
              </div>
              <input
                type="range"
                min={45}
                max={100}
                step={5}
                value={prefs.brightness ?? 100}
                onChange={(e) => onUpdatePrefs({ brightness: Number(e.target.value) })}
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-medium text-[#6E675F] dark:text-[#A79E93]">Warm Filter</span>
                <span className="font-semibold tabular-nums">{prefs.warmth ?? 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                step={5}
                value={prefs.warmth ?? 0}
                onChange={(e) => onUpdatePrefs({ warmth: Number(e.target.value) })}
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#F0ECE3] dark:border-[#342F28]">
            {(
              [
                { id: 'lora', label: 'Lora' },
                { id: 'fraunces', label: 'Fraunces' },
                { id: 'merriweather', label: 'Merri' },
                { id: 'garamond', label: 'Garamond' },
                { id: 'sans', label: 'Sans' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdatePrefs({ font: f.id })}
                className={`py-1.5 px-2.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  prefs.font === f.id
                    ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                    : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
                }`}
              >
                {f.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => onUpdatePrefs({ readingMode: isScrollMode ? 'paged' : 'scroll' })}
              className={`ml-auto py-1.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                isScrollMode
                  ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                  : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
              }`}
            >
              {isScrollMode ? 'Scroll Mode' : 'Paged Mode'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ focusMode: !prefs.focusMode })}
              className={`py-1.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                prefs.focusMode
                  ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                  : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
              }`}
            >
              Focus {prefs.focusMode ? 'On' : 'Off'}
            </button>

            <button
              type="button"
              onClick={() => onUpdatePrefs({ tapToDefine: prefs.tapToDefine === false ? true : false })}
              className={`py-1.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                prefs.tapToDefine === false
                  ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                  : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
              }`}
            >
              Word Tap {prefs.tapToDefine === false ? 'Paused' : 'On'}
            </button>
          </div>
        </div>
      )}

      {/* Main Layout: Reading Column + Side Dictionary / Translator / Notes Assistant */}
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Reading Canvas (Crisp PDF Paper Sheet) */}
        <article
          className={`relative overflow-hidden lg:col-span-8 border rounded-md sm:rounded-lg shadow-[0_14px_40px_-18px_rgba(30,27,24,0.28),0_2px_8px_rgba(30,27,24,0.08)] dark:shadow-[0_16px_48px_-14px_rgba(0,0,0,0.7)] ${sidePaddingClass} transition-colors ${PDF_SHEET_STYLES[prefs.theme]}`}
        >
          {warmthOverlayOpacity > 0 && (
            <div
              className="pointer-events-none absolute inset-0 z-10 bg-amber-400 mix-blend-multiply"
              style={{ opacity: warmthOverlayOpacity }}
            />
          )}
          {dimOverlayOpacity > 0 && (
            <div
              className="pointer-events-none absolute inset-0 z-20 bg-black"
              style={{ opacity: dimOverlayOpacity }}
            />
          )}
          {loading ? (
            <div className="py-20 sm:py-24 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#C48332]" />
              <p className="font-display text-lg font-semibold">Opening {book.title}...</p>
              <p className="text-xs opacity-70">Typesetting pages & organizing chapters</p>
            </div>
          ) : error ? (
            <div className="py-16 text-center space-y-4">
              <p className="text-sm opacity-80">{error}</p>
              <button
                type="button"
                onClick={onBack}
                className="px-5 py-2.5 rounded-xl bg-[#C48332] text-white text-sm font-semibold cursor-pointer"
              >
                Return to Book Details
              </button>
            </div>
          ) : currentChapter ? (
            <>
              {/* PDF Running Header Strip */}
              <div
                dir={isArabicBook ? 'rtl' : 'ltr'}
                className="mb-5 pb-2.5 border-b border-current/10 flex items-center justify-between gap-3 text-[11px] opacity-50 select-none"
              >
                <span className={`truncate ${isArabicBook ? 'font-arabic' : 'font-display italic'}`}>
                  {book.title}
                </span>
                <span className="truncate max-w-[45%] tabular-nums">
                  {isArabicBook ? `الفصل ${chapterIdx + 1}` : `Ch. ${chapterIdx + 1}`} · {currentChapter.readMinutes} min
                </span>
              </div>

              <header
                dir={isArabicBook ? 'rtl' : 'ltr'}
                className="mb-6 sm:mb-8 pb-5 sm:pb-6 border-b border-current/10 flex flex-col items-center text-center gap-3"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C48332] tabular-nums">
                  {isArabicBook ? `الفصل ${chapterIdx + 1}` : `Chapter ${chapterIdx + 1}`}
                </p>
                <h1 className={`text-xl sm:text-3xl font-semibold leading-snug max-w-xl ${isArabicBook ? 'font-arabic' : 'font-display'}`}>
                  {displayChapterTitle}
                </h1>
                <div aria-hidden="true" className="flex items-center justify-center gap-2.5 opacity-35">
                  <span className="h-px w-8 bg-current" />
                  <span className="text-[10px]">✦</span>
                  <span className="h-px w-8 bg-current" />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1" dir="ltr">
                  <button
                    type="button"
                    onClick={() => onOpenAudio(chapterIdx)}
                    className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-current/15 hover:border-[#C48332] text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px]"
                  >
                    <Headphones className="w-3.5 h-3.5 text-[#C48332]" />
                    <span>Listen</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSaveBook}
                    className={`sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px] ${
                      isBookSaved ? 'bg-[#C48332] border-[#C48332] text-white' : 'border-current/15'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isBookSaved ? 'fill-current' : ''}`} />
                    <span>{isBookSaved ? 'Saved' : 'Save'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNotesDrawer(true)}
                    className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-current/15 hover:border-[#C48332] text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px] tabular-nums"
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-[#C48332]" />
                    <span>Notes ({bookNotes.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHighlightPen((prev) => (prev ? null : 'amber'))}
                    className={`sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[38px] ${
                      highlightPen
                        ? 'bg-[#C48332] border-[#C48332] text-white'
                        : 'border-current/15 hover:border-[#C48332]'
                    }`}
                  >
                    <Highlighter className="w-3.5 h-3.5" />
                    <span>{highlightPen ? 'Pen On' : 'Highlight'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={enterFullscreen}
                    className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C48332]/50 bg-[#C48332]/10 text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] whitespace-nowrap cursor-pointer min-h-[38px]"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Full Screen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNoteComposer({
                        paragraphIndex: 0,
                        selectedText: displayChapterTitle,
                        noteText: '',
                        color: 'amber',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 hover:border-[#C48332] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-[#C48332]" />
                    <span>Add Note</span>
                  </button>
                </div>
              </header>

              {/* Helper Tip Bar */}
              {prefs.showReaderTips && (
                <div className="mb-6 sm:mb-7 px-3.5 py-2.5 rounded-lg bg-[#C48332]/10 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Tap any word to translate instantly · Drag across sentences to highlight or add notes
                  </span>
                </div>
              )}

              {/* Typeset PDF Prose Paragraphs */}
              <div className={`${PAGE_WIDTH_CLASSES[prefs.pageWidth || 'classic']} mx-auto min-h-[420px]`}>
                {visibleBlocks.map((block, idx) =>
                  renderParagraphWithHighlights(
                    block.text,
                    block.originalIndex,
                    block.kind,
                    pageStartIdx + idx
                  )
                )}
              </div>

              {/* Thin PDF Reading Progress Hairline */}
              <div className="mt-8 h-0.5 rounded-full bg-current/10 overflow-hidden">
                <div
                  className="h-full bg-[#C48332] transition-all duration-300"
                  style={{ width: `${Math.round(((safeSubPage + 1) / Math.max(1, totalSubPages)) * 100)}%` }}
                />
              </div>

              {/* Crisp PDF Footer Pagination */}
              <footer className="pt-4 sm:pt-5 flex items-center justify-between gap-2 sm:gap-4">
                <button
                  type="button"
                  disabled={chapterIdx === 0 && safeSubPage === 0}
                  onClick={() => goToSubPage(safeSubPage - 1)}
                  className="min-h-[42px] px-3 sm:px-4 py-2 rounded-lg border border-current/15 hover:border-[#C48332] text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{safeSubPage > 0 ? 'Prev' : 'Prev Ch'}</span>
                </button>

                <span className="text-[11px] sm:text-xs opacity-65 tabular-nums text-center">
                  — Page {safeSubPage + 1} of {totalSubPages} · Ch {chapterIdx + 1}/{textData?.chapters.length} —
                </span>

                <button
                  type="button"
                  disabled={
                    !textData ||
                    (chapterIdx >= textData.chapters.length - 1 && safeSubPage >= totalSubPages - 1)
                  }
                  onClick={() => goToSubPage(safeSubPage + 1)}
                  className="min-h-[42px] px-3.5 sm:px-5 py-2 rounded-lg bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>{safeSubPage < totalSubPages - 1 ? 'Next' : 'Next Ch'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </footer>
            </>
          ) : null}
        </article>

        {/* Sticky Desktop Word Explanation, Translation & Quick Study Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          {/* Word Explanation & Translation Card */}
          <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C48332]" />
                <h2 className="font-display font-semibold text-base text-[#1E1B18] dark:text-[#FAF8F4]">
                  Define & Translate
                </h2>
              </div>
              {activeWordOrText && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWord(null);
                    setTranslateTargetText(null);
                    setDefinition(null);
                    setTranslation(null);
                    setDefError(null);
                    setTransError(null);
                  }}
                  aria-label="Clear word"
                  className="p-1 text-[#6E675F] hover:text-[#1E1B18] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {!activeWordOrText ? (
              <div className="py-6 text-center space-y-2">
                <BookMarked className="w-8 h-8 text-[#C48332]/70 mx-auto" />
                <p className="text-sm font-medium text-[#1E1B18] dark:text-[#FAF8F4]">
                  Tap any English word or highlight a sentence
                </p>
                <p className="text-xs text-[#6E675F] dark:text-[#A79E93] leading-relaxed">
                  Get instant English definitions, pronunciation audio, Arabic / Darija / French translations, and color highlights.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Word Header + Audio + Color Swatches */}
                <div className="pb-3 border-b border-[#F0ECE3] dark:border-[#342F28] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] break-words">
                        {definition?.word || activeWordOrText}
                      </h3>
                      {definition?.phonetic && (
                        <p className="text-xs font-mono text-[#A86D24] dark:text-[#E2A856] mt-0.5">
                          {definition.phonetic}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => playWordAudio(definition?.word || activeWordOrText, definition?.audioUrl)}
                      aria-label={`Pronounce ${activeWordOrText}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856] flex items-center justify-center hover:bg-[#C48332] hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Instant Translation Section */}
                <div className="rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5 text-[#C48332]" />
                      <span>Translate to</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {TRANSLATION_LANGS.map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() =>
                          runTranslate(
                            activeWordOrText,
                            lang.id,
                            selectedParagraphCtx?.text
                          )
                        }
                        className={`py-1.5 px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          targetLang === lang.id && (translation || loadingTrans)
                            ? 'bg-[#C48332] text-white'
                            : 'bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                        }`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>

                  {loadingTrans ? (
                    <div className="flex items-center gap-2 py-2 text-xs text-[#6E675F]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C48332]" />
                      <span>Translating...</span>
                    </div>
                  ) : transError ? (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{transError}</p>
                  ) : translation ? (
                    <div
                      dir={isRtlLang ? 'rtl' : 'ltr'}
                      className="pt-1 space-y-1.5 text-sm"
                    >
                      <p className="font-semibold text-[#A86D24] dark:text-[#E2A856] text-base leading-snug">
                        {translation.translatedText}
                      </p>
                      {translation.explanation && (
                        <p className="text-xs text-[#6E675F] dark:text-[#A79E93] leading-relaxed">
                          {translation.explanation}
                        </p>
                      )}
                      <button
                        type="button"
                        dir="ltr"
                        onClick={() => {
                          setWordNoteText(translation.translatedText);
                          setWordNoteSaved(false);
                        }}
                        className="text-[11px] font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
                      >
                        + Put translation in note
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                      Tap العربية, الدارجة, Français, or Español to translate instantly.
                    </p>
                  )}
                </div>

                {/* Inline Color & Note Box (Desktop Side Card) */}
                <div className="rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1.5">
                      <NotebookPen className="w-3.5 h-3.5 text-[#C48332]" />
                      <span>Highlight Color &amp; Note</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => {
                            setWordColor(col);
                            setWordNoteSaved(false);
                          }}
                          title={`Choose ${HIGHLIGHT_CLASSES[col].label}`}
                          aria-label={`Choose ${HIGHLIGHT_CLASSES[col].label}`}
                          className={`w-6 h-6 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border transition-transform cursor-pointer ${
                            wordColor === col
                              ? 'ring-2 ring-[#C48332] ring-offset-1 scale-110 border-black/20'
                              : 'border-black/15 opacity-80 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    dir="auto"
                    value={wordNoteText}
                    onChange={(e) => {
                      setWordNoteText(e.target.value);
                      setWordNoteSaved(false);
                    }}
                    placeholder="Write your note on this word..."
                    className="w-full p-2.5 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-xs text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    {editingWordNoteId ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteNote(editingWordNoteId);
                          setEditingWordNoteId(null);
                          setWordNoteText('');
                          setWordNoteSaved(false);
                        }}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      disabled={savingNote}
                      onClick={handleSaveWordColorAndNote}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold text-white transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                        wordNoteSaved ? 'bg-emerald-600' : 'bg-[#C48332] hover:bg-[#A86D24]'
                      }`}
                    >
                      {wordNoteSaved ? <Check className="w-3.5 h-3.5" /> : <Highlighter className="w-3.5 h-3.5" />}
                      <span>
                        {savingNote
                          ? 'Saving...'
                          : wordNoteSaved
                            ? 'Saved!'
                            : editingWordNoteId
                              ? 'Update Color & Note'
                              : 'Save Color & Note'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* English Dictionary Meanings (for tapped single words) */}
                {selectedWord && (
                  <>
                    {loadingDef ? (
                      <div className="py-4 flex items-center justify-center gap-2 text-xs text-[#6E675F]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#C48332]" />
                        <span>Looking up English definition...</span>
                      </div>
                    ) : defError ? (
                      <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">{defError}</p>
                    ) : definition ? (
                      <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                        {definition.meanings.map((m, i) => (
                          <div key={i} className="space-y-1">
                            <p className="text-xs font-semibold italic text-[#A86D24] dark:text-[#E2A856]">
                              {m.partOfSpeech}
                            </p>
                            <ol className="space-y-1.5 list-decimal list-inside text-sm text-[#1E1B18] dark:text-[#FAF8F4]">
                              {m.definitions.map((d, j) => (
                                <li key={j} className="leading-relaxed">
                                  <span>{d.definition}</span>
                                  {d.example && (
                                    <p className="text-xs text-[#6E675F] dark:text-[#A79E93] italic mt-0.5 pl-4">
                                      “{d.example}”
                                    </p>
                                  )}
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={handleSaveVocabulary}
                      disabled={
                        savedVocabWords.has(selectedWord.toLowerCase()) ||
                        justSavedWord === selectedWord.toLowerCase()
                      }
                      className="w-full h-11 rounded-xl bg-[#C48332] hover:bg-[#A86D24] disabled:bg-emerald-600 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {savedVocabWords.has(selectedWord.toLowerCase()) ||
                      justSavedWord === selectedWord.toLowerCase() ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Saved to Vocabulary Bank</span>
                        </>
                      ) : (
                        <>
                          <Bookmark className="w-4 h-4" />
                          <span>Save Word to Vocabulary</span>
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Quick Notes Summary Card */}
          <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4]">
                Notes & Highlights ({bookNotes.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowNotesDrawer(true)}
                className="text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
              >
                Manage All
              </button>
            </div>
            {bookNotes.length === 0 ? (
              <p className="text-xs text-[#6E675F] dark:text-[#A79E93] leading-relaxed">
                Turn on Highlight Pen or select any text while reading to color passages or attach study notes.
              </p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {bookNotes.slice(0, 4).map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => goToChapter(note.chapterIndex, note.paragraphIndex)}
                    className="w-full text-left p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${HIGHLIGHT_CLASSES[note.color].swatch}`} />
                      <span className="text-[11px] font-semibold text-[#A86D24] dark:text-[#E2A856]">
                        Chapter {note.chapterIndex + 1}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#1E1B18] dark:text-[#FAF8F4] line-clamp-1 mt-0.5">
                      “{note.selectedText}”
                    </p>
                    {note.noteText && (
                      <p className="text-xs text-[#6E675F] dark:text-[#A79E93] line-clamp-1 mt-0.5">
                        {note.noteText}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Floating Selection Bar (when user highlights/selects a sentence or phrase) */}
      {selectionDraft && (
        <div className="fixed bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 z-[65] bg-[#1E1B18] text-white rounded-2xl shadow-xl px-3 sm:px-4 py-2 flex items-center gap-2 border border-white/15 max-w-[94vw] overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setSelectedWord(null);
              setEditingWordNoteId(null);
              setWordColor('amber');
              setWordNoteText('');
              setWordNoteSaved(false);
              setSelectedParagraphCtx({
                pIndex: selectionDraft.paragraphIndex,
                text: selectionDraft.paragraphText,
              });
              runTranslate(selectionDraft.text, targetLang, selectionDraft.paragraphText);
              setSelectionDraft(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#C48332] hover:bg-[#A86D24] text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            <span>Translate</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const firstWord = selectionDraft.text.split(/\s+/)[0];
              lookupWord(firstWord, selectionDraft.paragraphIndex, selectionDraft.paragraphText);
              setSelectionDraft(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Define
          </button>

          <div className="h-4 w-px bg-white/20 shrink-0" />

          <span className="text-[11px] text-white/70 whitespace-nowrap flex items-center gap-1">
            <Highlighter className="w-3.5 h-3.5" />
          </span>
          {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
            <button
              key={col}
              type="button"
              disabled={savingNote}
              onClick={() => quickHighlight(col)}
              aria-label={`Highlight ${col}`}
              className={`w-6 h-6 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border-2 border-white/60 hover:scale-110 transition-transform cursor-pointer shrink-0`}
            />
          ))}

          <div className="h-4 w-px bg-white/20 shrink-0" />

          <button
            type="button"
            onClick={openNoteModalFromSelection}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Note</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectionDraft(null)}
            aria-label="Close selection menu"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-white/70 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile + Full-Screen Word Translation, Color & Note Bottom Sheet */}
      {activeWordOrText && (
        <>
          <div
            onClick={() => {
              setSelectedWord(null);
              setTranslateTargetText(null);
              setDefinition(null);
              setTranslation(null);
            }}
            className={`${isFullscreen ? '' : 'lg:hidden '}fixed inset-0 z-[60] bg-black/30 backdrop-blur-[1px]`}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className={`${
              isFullscreen
                ? 'fixed inset-x-0 bottom-0 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:bottom-5 sm:w-full sm:max-w-lg sm:rounded-3xl sm:border '
                : 'lg:hidden fixed inset-x-0 bottom-0 '
            }z-[70] bg-white dark:bg-[#221F1B] border-t border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl shadow-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-h-[82vh] overflow-y-auto space-y-3`}
          >
            <div className="w-10 h-1.5 bg-[#D6CEBE] dark:bg-[#4A443C] rounded-full mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <h3 dir="auto" className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4] break-words">
                  {definition?.word || activeWordOrText}
                </h3>
                {definition?.phonetic && (
                  <p className="text-xs font-mono text-[#A86D24] dark:text-[#E2A856]">{definition.phonetic}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => playWordAudio(definition?.word || activeWordOrText, definition?.audioUrl)}
                  aria-label="Pronounce word"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] flex items-center justify-center cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Close definition"
                  onClick={() => {
                    setSelectedWord(null);
                    setTranslateTargetText(null);
                    setDefinition(null);
                    setTranslation(null);
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FAF8F4] dark:bg-[#181614] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Instant Translation Row */}
            <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-3 space-y-2">
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {TRANSLATION_LANGS.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() =>
                      runTranslate(activeWordOrText, lang.id, selectedParagraphCtx?.text)
                    }
                    className={`min-h-[36px] py-1.5 px-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      targetLang === lang.id && (translation || loadingTrans)
                        ? 'bg-[#C48332] text-white'
                        : 'bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28]'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
              {loadingTrans ? (
                <div className="flex items-center gap-2 text-xs text-[#6E675F]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C48332]" />
                  <span>Translating...</span>
                </div>
              ) : transError ? (
                <p className="text-xs text-rose-600">{transError}</p>
              ) : translation ? (
                <div dir={isRtlLang ? 'rtl' : 'ltr'} className="space-y-1">
                  <p className="font-semibold text-base text-[#A86D24] dark:text-[#E2A856]">
                    {translation.translatedText}
                  </p>
                  {translation.explanation && (
                    <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">{translation.explanation}</p>
                  )}
                  <button
                    type="button"
                    dir="ltr"
                    onClick={() => {
                      setWordNoteText(translation.translatedText);
                      setWordNoteSaved(false);
                    }}
                    className="text-[11px] font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
                  >
                    + Put translation in note
                  </button>
                </div>
              ) : null}
            </div>

            {/* Inline Color Picker + Note Writer */}
            <div className="rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1.5">
                  <NotebookPen className="w-3.5 h-3.5 text-[#C48332]" />
                  <span>Color &amp; Note</span>
                </span>
                <div className="flex items-center gap-2">
                  {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => {
                        setWordColor(col);
                        setWordNoteSaved(false);
                      }}
                      aria-label={`Choose ${HIGHLIGHT_CLASSES[col].label}`}
                      className={`w-7 h-7 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border cursor-pointer transition-transform ${
                        wordColor === col
                          ? 'ring-2 ring-[#C48332] ring-offset-1 scale-110 border-black/25'
                          : 'border-black/15 opacity-80'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                dir="auto"
                value={wordNoteText}
                onChange={(e) => {
                  setWordNoteText(e.target.value);
                  setWordNoteSaved(false);
                }}
                placeholder="Write a note on this word..."
                className="w-full p-2.5 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-xs text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
              />
              <div className="flex items-center justify-between gap-2">
                {editingWordNoteId ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteNote(editingWordNoteId);
                      setEditingWordNoteId(null);
                      setWordNoteText('');
                      setWordNoteSaved(false);
                    }}
                    className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Remove Highlight
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={handleSaveWordColorAndNote}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                    wordNoteSaved ? 'bg-emerald-600' : 'bg-[#C48332] hover:bg-[#A86D24]'
                  }`}
                >
                  {wordNoteSaved ? <Check className="w-3.5 h-3.5" /> : <Highlighter className="w-3.5 h-3.5" />}
                  <span>
                    {savingNote
                      ? 'Saving...'
                      : wordNoteSaved
                        ? 'Saved!'
                        : editingWordNoteId
                          ? 'Update Color & Note'
                          : 'Save Color & Note'}
                  </span>
                </button>
              </div>
            </div>

            {selectedWord && (
              <>
                {loadingDef ? (
                  <div className="py-3 flex items-center gap-2 text-xs text-[#6E675F]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#C48332]" />
                    <span>Looking up definition...</span>
                  </div>
                ) : defError ? (
                  <p className="text-xs text-[#6E675F]">{defError}</p>
                ) : definition ? (
                  <div className="space-y-2">
                    {definition.meanings.slice(0, 2).map((m, i) => (
                      <div key={i}>
                        <p className="text-xs font-semibold italic text-[#A86D24]">{m.partOfSpeech}</p>
                        <p className="text-sm text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
                          {m.definitions[0]?.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={handleSaveVocabulary}
                  disabled={
                    savedVocabWords.has(selectedWord.toLowerCase()) ||
                    justSavedWord === selectedWord.toLowerCase()
                  }
                  className="w-full h-11 rounded-xl bg-[#C48332] hover:bg-[#A86D24] disabled:bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bookmark className="w-4 h-4" />
                  <span>
                    {savedVocabWords.has(selectedWord.toLowerCase()) ||
                    justSavedWord === selectedWord.toLowerCase()
                      ? 'Saved to Vocabulary Bank'
                      : 'Save Word to Vocabulary'}
                  </span>
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* Chapters Slide-Over Modal */}
      {showChapters && textData && (
        <div className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#221F1B] h-full flex flex-col border-l border-[#E6E0D4] dark:border-[#342F28]">
            <div className="p-5 border-b border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-lg text-[#1E1B18] dark:text-[#FAF8F4]">
                  Chapters ({textData.chapters.length})
                </h2>
                <p className="text-xs text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                  {textData.totalWords.toLocaleString()} words · ~{textData.estimatedPages} pages
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowChapters(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#F0ECE3] dark:divide-[#342F28]">
              {textData.chapters.map((ch) => (
                <button
                  key={ch.index}
                  type="button"
                  onClick={() => goToChapter(ch.index)}
                  className={`w-full text-left px-5 py-4 transition-colors cursor-pointer ${
                    ch.index === chapterIdx
                      ? 'bg-[#FDF4E7] dark:bg-[#36291A]'
                      : 'hover:bg-[#FAF8F4] dark:hover:bg-[#2C2721]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#A86D24] dark:text-[#E2A856] font-semibold tabular-nums">
                    <span>Chapter {ch.index + 1}</span>
                    <span>{ch.readMinutes} min</span>
                  </div>
                  <p className="font-display text-sm font-medium text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
                    {ch.title}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Notes & Highlights Slide-Over Drawer */}
      {showNotesDrawer && (
        <div className="fixed inset-0 z-[70] bg-black/45 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#221F1B] h-full flex flex-col border-l border-[#E6E0D4] dark:border-[#342F28]">
            <div className="p-5 border-b border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-lg text-[#1E1B18] dark:text-[#FAF8F4]">
                  Notes & Highlights
                </h2>
                <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">{book.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowNotesDrawer(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {bookNotes.length === 0 ? (
                <p className="text-sm text-[#6E675F] dark:text-[#A79E93] text-center py-12">
                  No notes or highlights yet for this book. Turn on Highlight Pen or select any text while reading!
                </p>
              ) : (
                bookNotes.map((note) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          goToChapter(note.chapterIndex, note.paragraphIndex);
                          setShowNotesDrawer(false);
                        }}
                        className="text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer flex items-center gap-1.5"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${HIGHLIGHT_CLASSES[note.color].swatch}`} />
                        <span>Chapter {note.chapterIndex + 1} · Jump to text</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        aria-label="Delete note"
                        className="p-1.5 text-[#6E675F] hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs font-medium italic text-[#1E1B18] dark:text-[#FAF8F4]">
                      “{note.selectedText}”
                    </p>
                    {note.noteText && (
                      <p className="text-sm text-[#4A453F] dark:text-[#CFC7BD] leading-relaxed">
                        {note.noteText}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotesDrawer(false);
                        setNoteComposer({
                          paragraphIndex: note.paragraphIndex,
                          selectedText: note.selectedText,
                          noteText: note.noteText || '',
                          color: note.color,
                          editingNoteId: note.id,
                        });
                      }}
                      className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] underline cursor-pointer"
                    >
                      Edit Color / Note
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Note & Highlight Composer Modal */}
      {noteComposer && (
        <div className="fixed inset-0 z-[75] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveComposerNote}
            className="w-full max-w-lg bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                {noteComposer.editingNoteId ? 'Edit Highlight & Note' : 'Highlight & Add Note'}
              </h3>
              <button
                type="button"
                onClick={() => setNoteComposer(null)}
                className="p-1.5 text-[#6E675F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-xs italic text-[#4A453F] dark:text-[#CFC7BD] max-h-28 overflow-y-auto">
              “{noteComposer.selectedText}”
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Highlight Color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setNoteComposer({ ...noteComposer, color: col })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border cursor-pointer ${
                      noteComposer.color === col
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A]'
                        : 'border-[#E6E0D4] dark:border-[#342F28]'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${HIGHLIGHT_CLASSES[col].swatch}`} />
                    <span>{HIGHLIGHT_CLASSES[col].label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Your Note (Optional)
              </label>
              <textarea
                rows={4}
                value={noteComposer.noteText}
                onChange={(e) => setNoteComposer({ ...noteComposer, noteText: e.target.value })}
                placeholder="Write a translation, reflection, character reminder, or vocabulary note..."
                className="w-full p-3.5 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {noteComposer.editingNoteId ? (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteNote(noteComposer.editingNoteId!);
                    setNoteComposer(null);
                  }}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Remove Highlight
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoteComposer(null)}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#6E675F] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingNote ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Floating Karaoke Read-Along Control Bar */}
      {readAlongActive && (
        <div
          className={`fixed inset-x-0 z-[60] flex justify-center px-2.5 sm:px-3 pointer-events-none transition-all duration-200 ${
            isFullscreen && showFullscreenHud
              ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))]'
              : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))]'
          }`}
        >
          <div
            className={`pointer-events-auto flex flex-nowrap items-center justify-center gap-1 sm:gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl border shadow-2xl backdrop-blur-md transition-colors max-w-[97vw] overflow-x-auto no-scrollbar ${
              prefs.theme === 'dark' || prefs.theme === 'oled'
                ? 'bg-[#1B1916]/95 border-[#3A352E] text-[#F5EFE6]'
                : 'bg-[#FFFDF9]/95 border-[#E2D8C8] text-[#1A1A1A]'
            }`}
          >
            {/* Active Voice Label */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold tracking-tight ${
                prefs.theme === 'dark' || prefs.theme === 'oled'
                  ? 'bg-white/10 text-[#E6D5B8]'
                  : 'bg-[#F3ECE0] text-[#5B4930]'
              }`}
              title="Active reading voice"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#C48332]" />
              <span className="truncate max-w-[110px]">{readAlongVoiceLabel}</span>
            </div>

            {/* Highlight Color Swatches */}
            <div className="flex items-center gap-1.5 px-1.5" role="group" aria-label="Read-along highlight color">
              {(
                [
                  { id: 'amber', swatch: 'bg-[#C48332]', label: 'Amber' },
                  { id: 'sky', swatch: 'bg-sky-600', label: 'Sky' },
                  { id: 'sage', swatch: 'bg-emerald-600', label: 'Green' },
                  { id: 'rose', swatch: 'bg-rose-600', label: 'Rose' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReadAlongColor(opt.id)}
                  aria-label={`Highlight color ${opt.label}`}
                  title={`Highlight: ${opt.label}`}
                  className={`w-4 h-4 rounded-full ${opt.swatch} cursor-pointer transition-transform ${
                    readAlongColor === opt.id
                      ? 'scale-110 ring-2 ring-offset-2 ring-[#C48332] ring-offset-transparent'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              ))}
            </div>

            <div className="w-px h-5 bg-[#E2D8C8] dark:bg-[#3A352E] hidden sm:block" />

            {/* Transport Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepReadAlong(-1)}
                aria-label="Previous paragraph"
                title="Previous paragraph"
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleReadAlong}
                aria-label={readAlongPaused ? 'Resume reading' : 'Pause reading'}
                title={readAlongPaused ? 'Resume' : 'Pause'}
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white shadow-sm cursor-pointer transition-colors"
              >
                {readAlongPaused ? (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                ) : (
                  <Pause className="w-4 h-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={() => stepReadAlong(1)}
                aria-label="Next paragraph"
                title="Next paragraph"
                className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Speed Cycle */}
            <button
              type="button"
              onClick={cycleReadAlongRate}
              aria-label="Change reading speed"
              title="Reading speed"
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                prefs.theme === 'dark' || prefs.theme === 'oled'
                  ? 'bg-white/10 hover:bg-white/15 text-[#F5EFE6]'
                  : 'bg-[#F3ECE0] hover:bg-[#E7DCC8] text-[#3B332A]'
              }`}
            >
              {readAlongRate}×
            </button>

            {/* Close / Stop */}
            <button
              type="button"
              onClick={stopReadAlong}
              aria-label="Stop read-along"
              title="Stop Read-Along"
              className="p-2 rounded-xl text-[#8A8279] hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
