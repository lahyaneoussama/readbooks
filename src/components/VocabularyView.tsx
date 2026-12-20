import { useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  List,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { VocabularyWord } from '../types/book';
import { applyClearVoice, playArabicTtsAudio, stopArabicTts } from '../utils/englishVoice';

interface VocabularyViewProps {
  words: VocabularyWord[];
  onToggleMastered: (id: string) => void;
  onDeleteWord: (id: string) => void;
  onBrowseBooks: () => void;
}

type VocabMode = 'list' | 'flashcards' | 'quiz';
type QuizDirection = 'word_to_def' | 'def_to_word';

function shortDef(definition: string): string {
  const clean = definition.trim();
  if (clean.length <= 130) return clean;
  return `${clean.slice(0, 127).trimEnd()}…`;
}

function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function VocabularyView({
  words,
  onToggleMastered,
  onDeleteWord,
  onBrowseBooks,
}: VocabularyViewProps) {
  const [mode, setMode] = useState<VocabMode>('list');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'learning' | 'mastered'>('all');

  // Flashcards state
  const [cardPoolFilter, setCardPoolFilter] = useState<'all' | 'learning'>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);

  // Quiz state
  const [quizDirection, setQuizDirection] = useState<QuizDirection>('word_to_def');
  const [quizOrder, setQuizOrder] = useState<VocabularyWord[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoiceId, setQuizChoiceId] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [quizSeed, setQuizSeed] = useState(0);

  const speakWord = (word: string) => {
    const isArabic = /[\u0600-\u06FF]/.test(word);
    if (isArabic) {
      void playArabicTtsAudio(word, { rate: 0.92 });
      return;
    }
    stopArabicTts();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      applyClearVoice(u, 'en');
      u.rate = 0.92;
      window.speechSynthesis.speak(u);
    }
  };

  const filtered = words.filter((w) => {
    const matchesSearch =
      !search.trim() ||
      w.word.toLowerCase().includes(search.toLowerCase()) ||
      w.definition.toLowerCase().includes(search.toLowerCase());
    const matchesFilter =
      filter === 'all' ? true : filter === 'mastered' ? w.mastered : !w.mastered;
    return matchesSearch && matchesFilter;
  });

  const masteredCount = words.filter((w) => w.mastered).length;
  const learningCount = words.length - masteredCount;

  // Flashcard deck
  const cardDeck = useMemo(() => {
    const base = cardPoolFilter === 'learning' ? words.filter((w) => !w.mastered) : words;
    if (shuffleSeed === 0) return base;
    return shuffleItems(base);
  }, [words, cardPoolFilter, shuffleSeed]);

  const safeCardIdx = cardDeck.length > 0 ? cardIndex % cardDeck.length : 0;
  const activeCard = cardDeck[safeCardIdx] || null;

  const goCard = (delta: number) => {
    if (cardDeck.length === 0) return;
    setIsFlipped(false);
    setCardIndex((prev) => (prev + delta + cardDeck.length) % cardDeck.length);
  };

  const startQuiz = (dir: QuizDirection = quizDirection) => {
    const unmastered = words.filter((w) => !w.mastered);
    const pool = unmastered.length >= 4 ? unmastered : words;
    const picked = shuffleItems(pool).slice(0, Math.min(10, pool.length));
    setQuizDirection(dir);
    setQuizOrder(picked);
    setQuizIdx(0);
    setQuizChoiceId(null);
    setQuizScore(0);
    setQuizStreak(0);
    setQuizFinished(false);
    setQuizSeed((s) => s + 1);
  };

  const activeQuizWord = quizOrder[quizIdx] || null;

  const quizOptions = useMemo(() => {
    if (!activeQuizWord) return [];
    const distractors = shuffleItems(words.filter((w) => w.id !== activeQuizWord.id)).slice(0, 3);
    return shuffleItems([activeQuizWord, ...distractors]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuizWord?.id, quizSeed, words]);

  const handleSelectQuizOption = (option: VocabularyWord) => {
    if (!activeQuizWord || quizChoiceId !== null) return;
    setQuizChoiceId(option.id);
    if (option.id === activeQuizWord.id) {
      setQuizScore((s) => s + 1);
      setQuizStreak((st) => st + 1);
    } else {
      setQuizStreak(0);
    }
    speakWord(activeQuizWord.word);
  };

  const handleNextQuizQuestion = () => {
    if (quizIdx + 1 >= quizOrder.length) {
      setQuizFinished(true);
      return;
    }
    setQuizIdx((i) => i + 1);
    setQuizChoiceId(null);
  };

  const switchMode = (nextMode: VocabMode) => {
    setMode(nextMode);
    if (nextMode === 'flashcards') {
      setIsFlipped(false);
      setCardIndex(0);
    }
    if (nextMode === 'quiz' && words.length >= 2) {
      startQuiz(quizDirection);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header + Mode Switcher */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            My Vocabulary &amp; Practice
          </h1>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 tabular-nums">
            {words.length} saved · {learningCount} learning · {masteredCount} mastered
          </p>
        </div>

        {words.length > 0 && (
          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl w-full sm:w-fit">
            <button
              type="button"
              onClick={() => switchMode('list')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'list'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
              }`}
            >
              <List className="w-3.5 h-3.5 shrink-0" />
              <span>Words</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('flashcards')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'flashcards'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Flashcards</span>
            </button>
            <button
              type="button"
              onClick={() => switchMode('quiz')}
              className={`min-h-[38px] px-2.5 sm:px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                mode === 'quiz'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Quiz</span>
            </button>
          </div>
        )}
      </section>

      {words.length === 0 ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-12 text-center space-y-4">
          <BookMarked className="w-10 h-10 text-[#C48332] mx-auto" />
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Build your English vocabulary while reading
            </h2>
            <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 max-w-md mx-auto">
              Whenever you tap and translate a word inside a book, it automatically saves here for Flashcards and Quizzes.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseBooks}
            className="px-6 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold cursor-pointer"
          >
            Start Reading a Book
          </button>
        </div>
      ) : mode === 'flashcards' ? (
        /* ── FLASHCARDS MODE ── */
        <div className="max-w-xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setCardPoolFilter('all');
                  setCardIndex(0);
                  setIsFlipped(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  cardPoolFilter === 'all'
                    ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                    : 'text-[#6E675F] dark:text-[#A79E93]'
                }`}
              >
                All ({words.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setCardPoolFilter('learning');
                  setCardIndex(0);
                  setIsFlipped(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  cardPoolFilter === 'learning'
                    ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                    : 'text-[#6E675F] dark:text-[#A79E93]'
                }`}
              >
                Learning ({learningCount})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                {cardDeck.length > 0 ? `${safeCardIdx + 1} / ${cardDeck.length}` : '0 / 0'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShuffleSeed((s) => s + 1);
                  setCardIndex(0);
                  setIsFlipped(false);
                }}
                aria-label="Shuffle flashcards"
                title="Shuffle cards"
                className="p-2 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F] hover:text-[#C48332] cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!activeCard ? (
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-10 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                You mastered every word here!
              </p>
              <button
                type="button"
                onClick={() => setCardPoolFilter('all')}
                className="px-4 py-2 rounded-xl bg-[#C48332] text-white text-xs font-semibold cursor-pointer"
              >
                Review All Words
              </button>
            </div>
          ) : (
            <>
              {/* Progress Hairline */}
              <div className="h-1.5 rounded-full bg-[#EAE3D5] dark:bg-[#2E2A25] overflow-hidden">
                <div
                  className="h-full bg-[#C48332] transition-all duration-300"
                  style={{ width: `${((safeCardIdx + 1) / cardDeck.length) * 100}%` }}
                />
              </div>

              {/* Flip Card */}
              <div
                onClick={() => setIsFlipped((f) => !f)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setIsFlipped((f) => !f);
                  } else if (e.key === 'ArrowRight') {
                    goCard(1);
                  } else if (e.key === 'ArrowLeft') {
                    goCard(-1);
                  }
                }}
                className={`min-h-[240px] sm:min-h-[270px] rounded-3xl border shadow-lg p-5 sm:p-9 flex flex-col justify-between cursor-pointer select-none transition-all duration-200 ${
                  isFlipped
                    ? 'bg-[#FFF9F0] dark:bg-[#28221A] border-[#C48332]/50'
                    : 'bg-white dark:bg-[#221F1B] border-[#E6E0D4] dark:border-[#342F28]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A86D24] dark:text-[#E2A856]">
                    {isFlipped ? 'Meaning & Example' : 'Word'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakWord(activeCard.word);
                    }}
                    aria-label={`Pronounce ${activeCard.word}`}
                    className="w-10 h-10 rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856] flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {!isFlipped ? (
                  <div className="text-center my-6 sm:my-8 space-y-2">
                    <h2 className="font-display text-3xl sm:text-5xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] capitalize tracking-tight break-words">
                      {activeCard.word}
                    </h2>
                    {(activeCard.phonetic || activeCard.partOfSpeech) && (
                      <p className="text-sm text-[#A86D24] dark:text-[#E2A856]">
                        {[activeCard.phonetic, activeCard.partOfSpeech].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="my-5 space-y-3 text-center">
                    <p
                      dir="auto"
                      className="text-lg sm:text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed"
                    >
                      {activeCard.definition}
                    </p>
                    {activeCard.example && (
                      <p className="text-sm italic text-[#6E675F] dark:text-[#B9B0A4]">
                        “{activeCard.example}”
                      </p>
                    )}
                    {activeCard.bookTitle && (
                      <p className="text-xs text-[#8A8279] pt-1">
                        From: {activeCard.bookTitle}
                      </p>
                    )}
                  </div>
                )}

                <div className="text-center text-xs text-[#8A8279] dark:text-[#9E958A]">
                  {isFlipped ? 'Tap card to see word again' : 'Tap card to reveal meaning'}
                </div>
              </div>

              {/* Flashcard Action Controls */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => goCard(-1)}
                  aria-label="Previous card"
                  className="h-11 px-4 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1 text-xs font-semibold cursor-pointer hover:border-[#C48332]"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!activeCard.mastered) {
                      onToggleMastered(activeCard.id);
                    }
                    goCard(1);
                  }}
                  className="h-11 flex-1 max-w-[180px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{activeCard.mastered ? 'Mastered ✓' : 'Got It'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => goCard(1)}
                  aria-label="Next card"
                  className="h-11 px-4 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1 text-xs font-semibold cursor-pointer hover:border-[#C48332]"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      ) : mode === 'quiz' ? (
        /* ── QUICK QUIZ MODE ── */
        <div className="max-w-xl mx-auto space-y-5">
          {words.length < 2 ? (
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-10 text-center space-y-3">
              <HelpCircle className="w-10 h-10 text-[#C48332] mx-auto" />
              <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Save at least 2 words to start a quiz
              </h2>
              <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
                Keep reading and tap unfamiliar words to grow your quiz deck automatically.
              </p>
              <button
                type="button"
                onClick={onBrowseBooks}
                className="px-5 py-2.5 rounded-xl bg-[#C48332] text-white text-xs font-semibold cursor-pointer"
              >
                Read a Book
              </button>
            </div>
          ) : quizFinished ? (
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-9 text-center space-y-5 shadow-md">
              <Trophy className="w-12 h-12 text-[#C48332] mx-auto" />
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Quiz Complete!
                </h2>
                <p className="text-sm text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                  Score: <span className="font-bold text-[#C48332]">{quizScore}</span> / {quizOrder.length} (
                  {Math.round((quizScore / Math.max(1, quizOrder.length)) * 100)}%)
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => startQuiz(quizDirection)}
                  className="px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('flashcards')}
                  className="px-5 py-2.5 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] cursor-pointer"
                >
                  Review Flashcards
                </button>
              </div>
            </div>
          ) : activeQuizWord ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl">
                  <button
                    type="button"
                    onClick={() => startQuiz('word_to_def')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      quizDirection === 'word_to_def'
                        ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                        : 'text-[#6E675F] dark:text-[#A79E93]'
                    }`}
                  >
                    Word → Meaning
                  </button>
                  <button
                    type="button"
                    onClick={() => startQuiz('def_to_word')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      quizDirection === 'def_to_word'
                        ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                        : 'text-[#6E675F] dark:text-[#A79E93]'
                    }`}
                  >
                    Meaning → Word
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
                  <span className="text-[#6E675F] dark:text-[#A79E93]">
                    Q {quizIdx + 1}/{quizOrder.length}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Score: {quizScore}
                  </span>
                  {quizStreak >= 2 && (
                    <span className="text-[#C48332]">🔥 {quizStreak}</span>
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-6 sm:p-7 space-y-5 shadow-md">
                <div className="text-center space-y-2 py-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#A86D24] dark:text-[#E2A856]">
                    {quizDirection === 'word_to_def'
                      ? 'Choose the right meaning'
                      : 'Which word matches this meaning?'}
                  </p>
                  {quizDirection === 'word_to_def' ? (
                    <div className="flex items-center justify-center gap-2.5">
                      <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] capitalize">
                        {activeQuizWord.word}
                      </h2>
                      <button
                        type="button"
                        onClick={() => speakWord(activeQuizWord.word)}
                        aria-label={`Pronounce ${activeQuizWord.word}`}
                        className="w-9 h-9 rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856] flex items-center justify-center cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <p
                      dir="auto"
                      className="text-lg font-medium text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed"
                    >
                      {shortDef(activeQuizWord.definition)}
                    </p>
                  )}
                </div>

                <div className="space-y-2.5">
                  {quizOptions.map((opt) => {
                    const isPicked = quizChoiceId === opt.id;
                    const isRight = opt.id === activeQuizWord.id;
                    const answered = quizChoiceId !== null;

                    let stateClass =
                      'bg-[#FAF8F4] dark:bg-[#1A1815] border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]';
                    if (answered) {
                      if (isRight) {
                        stateClass =
                          'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-200';
                      } else if (isPicked) {
                        stateClass =
                          'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-900 dark:text-rose-200';
                      } else {
                        stateClass =
                          'bg-[#FAF8F4] dark:bg-[#1A1815] border-[#E6E0D4] dark:border-[#342F28] opacity-55 text-[#6E675F]';
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={answered}
                        onClick={() => handleSelectQuizOption(opt)}
                        className={`w-full text-left px-4 py-3.5 rounded-2xl border text-sm font-medium transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${stateClass}`}
                      >
                        <span dir="auto" className={quizDirection === 'def_to_word' ? 'capitalize font-semibold' : ''}>
                          {quizDirection === 'word_to_def'
                            ? shortDef(opt.definition)
                            : opt.word}
                        </span>
                        {answered && isRight && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {answered && isPicked && !isRight && (
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {quizChoiceId !== null && (
                  <div className="pt-2 flex items-center justify-between gap-3">
                    {!activeQuizWord.mastered && quizChoiceId === activeQuizWord.id ? (
                      <button
                        type="button"
                        onClick={() => onToggleMastered(activeQuizWord.id)}
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Mark as Mastered
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={handleNextQuizQuestion}
                      className="px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <span>{quizIdx + 1 >= quizOrder.length ? 'See Results' : 'Next Word'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        /* ── WORDS LIST MODE ── */
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#6E675F] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter saved words..."
                className="w-full h-11 pl-11 pr-4 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-sm focus:outline-none focus:ring-2 focus:ring-[#C48332]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl w-fit">
              {(['all', 'learning', 'mastered'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    filter === f
                      ? 'bg-[#C48332] text-white'
                      : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => (
              <article
                key={item.id}
                className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] capitalize">
                        {item.word}
                      </h3>
                      <p className="text-xs text-[#A86D24] dark:text-[#E2A856]">
                        {[item.phonetic, item.partOfSpeech].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakWord(item.word)}
                      aria-label={`Pronounce ${item.word}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856] flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p dir="auto" className="text-sm text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed">
                    {item.definition}
                  </p>

                  {item.example && (
                    <p className="text-xs italic text-[#6E675F] dark:text-[#A79E93]">
                      “{item.example}”
                    </p>
                  )}

                  {item.bookTitle && (
                    <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93] pt-1 truncate">
                      From: {item.bookTitle}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#F0ECE3] dark:border-[#342F28] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onToggleMastered(item.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                      item.mastered
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{item.mastered ? 'Mastered' : 'Mark Mastered'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteWord(item.id)}
                    aria-label={`Delete ${item.word}`}
                    className="p-1.5 text-[#6E675F] hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
