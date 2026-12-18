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
  Moon,
  NotebookPen,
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
  ReaderTheme,
  ReadingNote,
  TranslationLanguage,
  TranslationResult,
  WordDefinition,
} from '../types/book';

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

const THEME_STYLES: Record<ReaderTheme, string> = {
  light: 'bg-white text-[#1E1B18] border-[#E6E0D4]',
  sepia: 'bg-[#F6EFE2] text-[#2D2419] border-[#E2D6C1]',
  dark: 'bg-[#181614] text-[#EAE4DC] border-[#2E2924]',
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

  // Word Definition & Translation State
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedParagraphCtx, setSelectedParagraphCtx] = useState<{ pIndex: number; text: string } | null>(null);
  const [definition, setDefinition] = useState<WordDefinition | null>(null);
  const [loadingDef, setLoadingDef] = useState(false);
  const [defError, setDefError] = useState<string | null>(null);
  const [justSavedWord, setJustSavedWord] = useState<string | null>(null);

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

  // Load full real book text
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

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

  const perPage = Math.max(4, prefs.paragraphsPerPage || 10);
  const currentChapter = textData?.chapters[chapterIdx];
  const totalSubPages = currentChapter
    ? Math.max(1, Math.ceil(currentChapter.paragraphs.length / perPage))
    : 1;
  const safeSubPage = Math.min(subPage, totalSubPages - 1);
  const pageStartIdx = safeSubPage * perPage;
  const visibleParagraphs = currentChapter
    ? currentChapter.paragraphs.slice(pageStartIdx, pageStartIdx + perPage)
    : [];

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
    readerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const goToSubPage = (nextSubPage: number) => {
    if (!textData) return;
    if (nextSubPage >= 0 && nextSubPage < totalSubPages) {
      setSubPage(nextSubPage);
      setSelectionDraft(null);
      readerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    setLoadingTrans(true);
    setTransError(null);
    setTranslation(null);

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          targetLang: lang,
          context: contextSentence || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not translate this text.');
      }
      setTranslation(data as TranslationResult);
    } catch (err) {
      setTransError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setLoadingTrans(false);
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
    setDefinition(null);
    setDefError(null);
    setTranslateTargetText(clean);
    setTranslation(null);
    setTransError(null);

    if (prefs.autoTranslateOnTap || isArabicWord) {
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
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      u.lang = /[\u0600-\u06FF]/.test(word) ? 'ar-SA' : 'en-US';
      u.rate = prefs.speechRate || 1;
      window.speechSynthesis.speak(u);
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

    lookupWord(cleaned, paragraphIndex, paragraphText);
  };

  const quickHighlight = async (color: HighlightColor, customText?: string, customPIndex?: number) => {
    if (!currentChapter) return;
    const textToHighlight = customText || selectionDraft?.text;
    const pIndex = customPIndex ?? selectionDraft?.paragraphIndex ?? 0;
    if (!textToHighlight) return;

    setSavingNote(true);
    try {
      await onAddNote({
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: chapterIdx,
        chapterTitle: currentChapter.title,
        paragraphIndex: pIndex,
        selectedText: textToHighlight,
        noteText: '',
        color,
      });
      setSelectionDraft(null);
      window.getSelection()?.removeAllRanges();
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
          className={`cursor-pointer rounded-sm transition-colors ${
            highlightPen ? 'hover:bg-[#C48332]/30' : 'hover:bg-[#C48332]/20'
          }`}
        >
          {tok}
        </span>
      );
    });
  };

  // Exact substring span highlighter so single words AND multi-word passages color cleanly
  const renderParagraphWithHighlights = (text: string, pIndex: number) => {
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

    return (
      <div key={pIndex} className="group/para relative">
        <p
          dir={isArabicBook ? 'rtl' : 'ltr'}
          onMouseUp={() => handleParagraphMouseUp(pIndex, text)}
          style={{
            fontSize: `${prefs.fontSize}px`,
            lineHeight: isArabicBook ? Math.max(1.9, prefs.lineHeight || 1.9) : prefs.lineHeight || 1.8,
            textAlign: isArabicBook && prefs.textAlign === 'left' ? 'right' : prefs.textAlign || 'left',
          }}
          className={`${isArabicBook ? 'font-arabic' : FONT_CLASSES[prefs.font]} mb-5 ${
            prefs.showDropCap && pIndex === 0 && !isArabicBook ? 'reader-dropcap' : ''
          }`}
        >
          {children}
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
                  prefs.theme === 'dark'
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

  return (
    <div ref={readerTopRef} className="pb-20">
      {/* Top Reader Bar */}
      <div className="sticky top-0 z-30 backdrop-blur-md bg-[#FAF8F4]/92 dark:bg-[#181614]/92 border-b border-[#E6E0D4] dark:border-[#2E2924] -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 sm:py-3 mb-4 sm:mb-6">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Exit reader"
              className="min-h-[42px] min-w-[42px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p dir="auto" className="font-display font-semibold text-xs sm:text-sm text-[#1E1B18] dark:text-[#FAF8F4] truncate">
                {book.title}
              </p>
              <p className="text-[11px] sm:text-xs text-[#6E675F] dark:text-[#A79E93] truncate tabular-nums">
                {currentChapter
                  ? `Ch ${chapterIdx + 1}/${textData?.chapters.length} · P${safeSubPage + 1}/${totalSubPages} · ${progressPercent}%`
                  : 'Loading book...'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Quick Highlight Pen Toggle */}
            <button
              type="button"
              onClick={() => setHighlightPen((prev) => (prev ? null : 'amber'))}
              title="Toggle Highlight Pen"
              aria-label="Toggle Highlight Pen"
              className={`min-h-[40px] min-w-[40px] sm:min-w-0 px-2 sm:px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                highlightPen
                  ? 'bg-[#C48332] border-[#C48332] text-white'
                  : 'border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332]'
              }`}
            >
              <Highlighter className="w-4 h-4" />
              <span className="hidden sm:inline">{highlightPen ? 'Pen On' : 'Highlight'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowChapters(true)}
              title="Chapters"
              aria-label="Open chapters"
              className="min-h-[40px] min-w-[40px] sm:min-w-0 px-2 sm:px-3 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <List className="w-4 h-4" />
              <span className="hidden sm:inline">Chapters</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotesDrawer(true)}
              title="Notes & Highlights"
              aria-label="Open notes and highlights"
              className="min-h-[40px] px-2 sm:px-3 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] text-xs font-semibold flex items-center gap-1 cursor-pointer tabular-nums"
            >
              <NotebookPen className="w-4 h-4 text-[#C48332]" />
              <span className="hidden sm:inline">Notes</span>
              <span className="text-[11px] sm:text-xs">({bookNotes.length})</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAudio(chapterIdx)}
              title="Listen to chapter"
              aria-label="Listen to chapter"
              className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] items-center justify-center cursor-pointer"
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
              onClick={() => setShowSettings((v) => !v)}
              title="Reader settings"
              aria-label="Typography and theme settings"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] flex items-center justify-center cursor-pointer"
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

      {/* Typography & Theme Settings Bar */}
      {showSettings && (
        <div className="max-w-4xl mx-auto mb-6 p-5 rounded-2xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4]">
              Quick Reading Settings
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
                All Settings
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

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">Page Theme</p>
              <div className="flex gap-1.5">
                {(['light', 'sepia', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdatePrefs({ theme: t })}
                    className={`flex-1 py-2 px-2 rounded-xl text-xs font-semibold border capitalize flex items-center justify-center gap-1 cursor-pointer ${
                      prefs.theme === t
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
                    }`}
                  >
                    {t === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                    <span>{t}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">Typeface</p>
              <div className="flex flex-wrap gap-1.5">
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
                max={28}
                step={1}
                value={prefs.fontSize}
                onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Layout: Reading Column + Side Dictionary / Translator / Notes Assistant */}
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Reading Canvas */}
        <article
          className={`lg:col-span-8 border rounded-2xl sm:rounded-3xl px-4 py-5 sm:p-10 md:p-12 transition-colors ${THEME_STYLES[prefs.theme]}`}
        >
          {loading ? (
            <div className="py-20 sm:py-24 flex flex-col items-center justify-center text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#C48332]" />
              <p className="font-display text-lg font-semibold">Opening {book.title}...</p>
              <p className="text-xs opacity-70">Downloading full text & organizing chapters</p>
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
              <header
                dir={isArabicBook ? 'rtl' : 'ltr'}
                className="mb-6 sm:mb-8 pb-5 sm:pb-6 border-b border-current/10 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4"
              >
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#C48332] tabular-nums">
                    {isArabicBook ? `الفصل ${chapterIdx + 1}` : `Chapter ${chapterIdx + 1}`} · {currentChapter.readMinutes} min read
                  </p>
                  <h1 className={`text-xl sm:text-3xl font-semibold mt-1.5 leading-snug ${isArabicBook ? 'font-arabic' : 'font-display'}`}>
                    {currentChapter.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto" dir="ltr">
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
                    onClick={() =>
                      setNoteComposer({
                        paragraphIndex: 0,
                        selectedText: currentChapter.title,
                        noteText: '',
                        color: 'amber',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 hover:border-[#C48332] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-[#C48332]" />
                    <span>Add Note</span>
                  </button>
                </div>
              </header>

              {/* Helper Tip Bar */}
              {prefs.showReaderTips && (
                <div className="mb-6 sm:mb-7 px-3.5 py-2.5 rounded-xl bg-[#C48332]/10 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Tap any word to define, translate, or highlight · Drag across sentences to color or add notes
                  </span>
                </div>
              )}

              {/* Prose Paragraphs (paginated for lightweight rendering) */}
              <div className={`${PAGE_WIDTH_CLASSES[prefs.pageWidth || 'classic']} mx-auto`}>
                {visibleParagraphs.map((para, idx) => renderParagraphWithHighlights(para, pageStartIdx + idx))}
              </div>

              {/* Lightweight Page & Chapter Pagination */}
              <footer className="mt-8 sm:mt-10 pt-5 sm:pt-6 border-t border-current/10 flex items-center justify-between gap-2 sm:gap-4">
                <button
                  type="button"
                  disabled={chapterIdx === 0 && safeSubPage === 0}
                  onClick={() => goToSubPage(safeSubPage - 1)}
                  className="min-h-[44px] px-3 sm:px-4 py-2.5 rounded-xl border border-current/15 hover:border-[#C48332] text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{safeSubPage > 0 ? 'Prev' : 'Prev Ch'}</span>
                </button>

                <span className="text-[11px] sm:text-xs opacity-75 tabular-nums text-center">
                  Page {safeSubPage + 1}/{totalSubPages} · Ch {chapterIdx + 1}/{textData?.chapters.length}
                </span>

                <button
                  type="button"
                  disabled={
                    !textData ||
                    (chapterIdx >= textData.chapters.length - 1 && safeSubPage >= totalSubPages - 1)
                  }
                  onClick={() => goToSubPage(safeSubPage + 1)}
                  className="min-h-[44px] px-3.5 sm:px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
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

                  {/* 1-Click Color Highlight Row */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#6E675F] dark:text-[#A79E93] flex items-center gap-1.5">
                      <Highlighter className="w-3.5 h-3.5 text-[#C48332]" />
                      <span>Color in book:</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                        <button
                          key={col}
                          type="button"
                          disabled={savingNote}
                          onClick={() =>
                            quickHighlight(
                              col,
                              activeWordOrText,
                              selectedParagraphCtx?.pIndex ?? 0
                            )
                          }
                          title={`Highlight in ${HIGHLIGHT_CLASSES[col].label}`}
                          aria-label={`Highlight in ${HIGHLIGHT_CLASSES[col].label}`}
                          className={`w-6 h-6 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border border-black/15 hover:scale-110 transition-transform cursor-pointer`}
                        />
                      ))}
                    </div>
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
                      className="pt-1 space-y-1 text-sm"
                    >
                      <p className="font-semibold text-[#A86D24] dark:text-[#E2A856] text-base leading-snug">
                        {translation.translatedText}
                      </p>
                      {translation.explanation && (
                        <p className="text-xs text-[#6E675F] dark:text-[#A79E93] leading-relaxed">
                          {translation.explanation}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                      Tap العربية, الدارجة, Français, or Español to translate instantly.
                    </p>
                  )}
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
        <div className="fixed bottom-4 md:bottom-8 left-1/2 -translate-x-1/2 z-40 bg-[#1E1B18] text-white rounded-2xl shadow-xl px-3 sm:px-4 py-2 flex items-center gap-2 border border-white/15 max-w-[94vw] overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setSelectedWord(null);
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

      {/* Mobile Word Definition & Translation Bottom Sheet */}
      {activeWordOrText && (
        <>
          <div
            onClick={() => {
              setSelectedWord(null);
              setTranslateTargetText(null);
              setDefinition(null);
              setTranslation(null);
            }}
            className="lg:hidden fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
          />
          <div className="lg:hidden fixed inset-x-0 bottom-0 z-50 bg-white dark:bg-[#221F1B] border-t border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl shadow-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] max-h-[78vh] overflow-y-auto space-y-3">
            <div className="w-10 h-1.5 bg-[#D6CEBE] dark:bg-[#4A443C] rounded-full mx-auto" />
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
                {(['amber', 'sage', 'sky', 'rose'] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      quickHighlight(col, activeWordOrText, selectedParagraphCtx?.pIndex ?? 0)
                    }
                    aria-label={`Highlight ${col}`}
                    className={`w-6 h-6 rounded-full ${HIGHLIGHT_CLASSES[col].swatch} border border-black/15 cursor-pointer`}
                  />
                ))}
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

            {/* Mobile Translate Row */}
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
                <p className="text-xs text-[#6E675F]">Translating...</p>
              ) : transError ? (
                <p className="text-xs text-rose-600">{transError}</p>
              ) : translation ? (
                <div dir={isRtlLang ? 'rtl' : 'ltr'} className="space-y-0.5">
                  <p className="font-semibold text-sm text-[#A86D24] dark:text-[#E2A856]">
                    {translation.translatedText}
                  </p>
                  {translation.explanation && (
                    <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">{translation.explanation}</p>
                  )}
                </div>
              ) : null}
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
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end">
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
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end">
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
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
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
    </div>
  );
}
