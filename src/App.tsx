import { useEffect, useMemo, useState } from 'react';
import { BookOpenText, Compass, Languages, Library, LogIn, LogOut, Moon, Search, SlidersHorizontal, Sparkles, Sun, User as UserIcon, X } from 'lucide-react';
import { ArabicBooksView } from './components/ArabicBooksView';
import { AudioPlayerView } from './components/AudioPlayerView';
import { BookDetailView } from './components/BookDetailView';
import { BookReaderView } from './components/BookReaderView';
import { BrandLogo } from './components/BrandLogo';
import { BrowseView } from './components/BrowseView';
import { DiscoverView } from './components/DiscoverView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibraryView } from './components/LibraryView';
import { NovelsView } from './components/NovelsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import { SnippetsFeedView } from './components/SnippetsFeedView';
import { VocabularyView } from './components/VocabularyView';
import { WelcomeSplash } from './components/WelcomeSplash';
import { useReaderStore } from './hooks/useReaderStore';
import type { BookSummary, LibraryEntry } from './types/book';
import { deleteCustomBook } from './utils/customBooks';

type AppView = 'discover' | 'snippets' | 'novels' | 'arabic' | 'browse' | 'library' | 'vocabulary' | 'detail' | 'reader' | 'audio';

function RBooksApp() {
  const store = useReaderStore();

  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('lectora_entered_v1') !== '1';
    } catch {
      return true;
    }
  });
  const [view, setView] = useState<AppView>('discover');
  const [previousView, setPreviousView] = useState<AppView>('discover');
  const [browseQuery, setBrowseQuery] = useState('');
  const [browseLevel, setBrowseLevel] = useState('');
  const [selectedBook, setSelectedBook] = useState<BookSummary | null>(null);
  const [readerStartChapter, setReaderStartChapter] = useState(0);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Catalog state for Discover
  const [featuredBooks, setFeaturedBooks] = useState<BookSummary[]>([]);
  const [gradedBooks, setGradedBooks] = useState<BookSummary[]>([]);
  const [epicBooks, setEpicBooks] = useState<BookSummary[]>([]);
  const [novelBooks, setNovelBooks] = useState<BookSummary[]>([]);
  const [arabicBooks, setArabicBooks] = useState<BookSummary[]>([]);
  const [categoryBooks, setCategoryBooks] = useState<BookSummary[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedLevel, setSelectedLevel] = useState('ALL-LEVELS');
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [loadingCategory, setLoadingCategory] = useState(false);

  // Sync html .dark class with user theme
  useEffect(() => {
    document.documentElement.classList.toggle('dark', store.prefs.theme === 'dark' || store.prefs.theme === 'oled');
  }, [store.prefs.theme]);

  // Load initial Graded A1-B2 Books + Epic Novels + Novels + Arabic + Popular Catalog
  useEffect(() => {
    let cancelled = false;
    setLoadingFeatured(true);

    fetch('/api/books?collection=graded')
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((d) => {
        if (!cancelled) setGradedBooks(d.books || []);
      })
      .catch(() => {});

    fetch('/api/books?collection=epic')
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((d) => {
        if (!cancelled) setEpicBooks(d.books || []);
      })
      .catch(() => {});

    fetch('/api/books?collection=novels&lang=all')
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((d) => {
        if (!cancelled) setNovelBooks(d.books || []);
      })
      .catch(() => {});

    fetch('/api/books?collection=arabic')
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((d) => {
        if (!cancelled) setArabicBooks(d.books || []);
      })
      .catch(() => {});

    fetch('/api/books?sort=popular&page=1')
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((d) => {
        if (!cancelled) setFeaturedBooks(d.books || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingFeatured(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load genre-filtered books when category changes
  useEffect(() => {
    if (selectedCategory === 'All') return;
    let cancelled = false;
    setLoadingCategory(true);

    fetch(`/api/books?topic=${encodeURIComponent(selectedCategory)}&sort=popular&page=1`)
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((data) => {
        if (!cancelled) setCategoryBooks(data.books || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingCategory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategory]);

  const savedIds = useMemo(() => new Set(store.library.map((l) => l.bookId)), [store.library]);
  const savedVocabWords = useMemo(
    () => new Set(store.vocabulary.map((v) => v.word.toLowerCase())),
    [store.vocabulary]
  );

  const activeContinueBook = useMemo(
    () => store.library.find((entry) => entry.status === 'reading') || store.library[0],
    [store.library]
  );

  const openBookDetail = (book: BookSummary) => {
    setPreviousView(view === 'detail' || view === 'reader' || view === 'audio' ? previousView : view);
    setSelectedBook(book);
    setView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openBookFromLibraryEntry = (entry: LibraryEntry) => {
    const summary: BookSummary = {
      id: entry.bookId,
      title: entry.title,
      authors: [{ name: entry.author, birthYear: null, deathYear: null }],
      subjects: [],
      bookshelves: [],
      category: entry.bookId.startsWith('local_') ? 'Personal' : 'Classic',
      downloadCount: 0,
      coverUrl: entry.bookId.startsWith('local_') ? '' : entry.coverUrl || `/api/cover/${entry.bookId}`,
      languages:
        entry.bookId.startsWith('ar_') || /[\u0600-\u06FF]/.test(entry.title) ? ['ar'] : ['en'],
      estimatedPages: Math.max(120, entry.totalChapters * 18),
    };
    setSelectedBook(summary);
    setReaderStartChapter(entry.currentChapterIndex || 0);
    setPreviousView('library');
    setView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImportCustomBook = (book: BookSummary, totalChapters: number) => {
    store.saveLibraryEntry(book, 'reading', 0, totalChapters);
    setSelectedBook(book);
    setReaderStartChapter(0);
    setPreviousView('library');
    setView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRemoveLibraryBook = (bookId: string) => {
    deleteCustomBook(bookId);
    store.removeFromLibrary(bookId);
  };

  const handleToggleSave = (book: BookSummary) => {
    if (savedIds.has(book.id)) {
      handleRemoveLibraryBook(book.id);
    } else {
      store.saveLibraryEntry(book, 'saved', 0, 1);
    }
  };

  const handleStartReading = (book: BookSummary, chapterIndex = 0) => {
    setSelectedBook(book);
    setReaderStartChapter(chapterIndex);
    setView('reader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartAudio = (book: BookSummary, chapterIndex = 0) => {
    setSelectedBook(book);
    setReaderStartChapter(chapterIndex);
    setView('audio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickSearch = (term: string) => {
    setBrowseQuery(term);
    setView('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dismissWelcome = (targetView: AppView = 'discover', levelFilter = '') => {
    try {
      sessionStorage.setItem('lectora_entered_v1', '1');
    } catch {
      // Ignore storage errors
    }
    if (levelFilter) {
      setBrowseLevel(levelFilter);
      setSelectedLevel(levelFilter);
    }
    setBrowseQuery('');
    setView(targetView);
    setShowWelcome(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedLibraryEntry = selectedBook
    ? store.library.find((l) => l.bookId === selectedBook.id)
    : undefined;

  const isImmersiveMode = view === 'reader' || view === 'audio' || view === 'snippets';

  if (showWelcome) {
    return (
      <WelcomeSplash
        onStartReading={() => dismissWelcome('discover')}
        onSelectLevel={(lvl) => dismissWelcome('browse', lvl)}
        onOpenBrowse={() => dismissWelcome('browse', '')}
        onSignIn={store.handleSignIn}
        isSignedIn={Boolean(store.user)}
        userName={store.user?.displayName}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[#FAF8F4] dark:bg-[#141210] text-[#1E1B18] dark:text-[#FAF8F4] transition-colors">
      {/* Top Navigation Bar (Strict 3-zone contract) */}
      {!isImmersiveMode && (
        <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md bg-[#FAF8F4]/92 dark:bg-[#141210]/92 border-b border-[#E6E0D4] dark:border-[#2C2721]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
            {/* Zone 1: Single-line Wordmark + Logo */}
            <button
              type="button"
              onClick={() => setView('discover')}
              className="whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
            >
              <BrandLogo size="md" />
            </button>

            {/* Zone 2: Clean Single-Line Nav Links */}
            <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-[#6E675F] dark:text-[#A79E93]">
              {(
                [
                  { id: 'discover', label: 'Discover' },
                  { id: 'snippets', label: 'First Lines' },
                  { id: 'novels', label: 'Novels' },
                  { id: 'arabic', label: 'Arabic' },
                  { id: 'browse', label: 'Browse' },
                  { id: 'library', label: 'My Library' },
                ] as const
              ).map((item) => {
                const active =
                  view === item.id || (view === 'detail' && previousView === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#1E1B18] dark:text-[#FAF8F4] border-[#C48332] font-semibold'
                        : 'border-transparent hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Install App + Settings icon + Primary Action */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton variant="header" />
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                aria-label="Reading Settings"
                title="Reading Settings"
                className="flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] items-center justify-center text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowAccountModal(true)}
                className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 sm:gap-2"
              >
                {store.user ? (
                  <>
                    <UserIcon className="w-3.5 h-3.5" />
                    <span className="max-w-[84px] sm:max-w-[110px] truncate">{store.user.displayName || 'Reader'}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content Canvas */}
      <main className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-8">
        {view === 'discover' && (
          <DiscoverView
            featuredBooks={featuredBooks}
            gradedBooks={gradedBooks}
            epicBooks={epicBooks}
            novelBooks={novelBooks}
            arabicBooks={arabicBooks}
            categoryBooks={categoryBooks}
            selectedCategory={selectedCategory}
            selectedLevel={selectedLevel}
            loadingFeatured={loadingFeatured}
            loadingCategory={loadingCategory}
            activeContinueBook={activeContinueBook}
            savedIds={savedIds}
            onSelectCategory={setSelectedCategory}
            onSelectLevel={setSelectedLevel}
            onSelectBook={openBookDetail}
            onContinueReading={openBookFromLibraryEntry}
            onToggleSave={handleToggleSave}
            onQuickSearch={handleQuickSearch}
            onOpenBrowse={() => {
              setBrowseQuery('');
              setBrowseLevel('');
              setView('browse');
            }}
            onOpenNovels={() => {
              setView('novels');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenArabic={() => {
              setView('arabic');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLibrary={() => {
              setView('library');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenSnippets={() => {
              setPreviousView('discover');
              setView('snippets');
              window.scrollTo({ top: 0, behavior: 'auto' });
            }}
          />
        )}

        {view === 'snippets' && (
          <SnippetsFeedView
            savedIds={savedIds}
            onBack={() => setView('discover')}
            onStartReading={(book) => {
              setPreviousView('snippets');
              handleStartReading(book, 0);
            }}
            onOpenDetails={(book) => {
              setPreviousView('snippets');
              setSelectedBook(book);
              setView('detail');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToggleSave={handleToggleSave}
          />
        )}

        {view === 'novels' && (
          <NovelsView
            savedIds={savedIds}
            onSelectBook={openBookDetail}
            onToggleSave={handleToggleSave}
          />
        )}

        {view === 'arabic' && (
          <ArabicBooksView
            savedIds={savedIds}
            onSelectBook={openBookDetail}
            onToggleSave={handleToggleSave}
          />
        )}

        {view === 'browse' && (
          <BrowseView
            initialQuery={browseQuery}
            initialLevel={browseLevel}
            savedIds={savedIds}
            onSelectBook={openBookDetail}
            onToggleSave={handleToggleSave}
          />
        )}

        {view === 'library' && (
          <LibraryView
            library={store.library}
            notes={store.notes}
            vocabulary={store.vocabulary}
            onOpenBook={openBookFromLibraryEntry}
            onImportBook={handleImportCustomBook}
            onRemoveBook={handleRemoveLibraryBook}
            onDeleteNote={store.deleteReadingNote}
            onToggleMastered={store.toggleVocabularyMastered}
            onDeleteWord={store.deleteVocabularyWord}
            onBrowseBooks={() => setView('browse')}
          />
        )}

        {view === 'vocabulary' && (
          <VocabularyView
            words={store.vocabulary}
            onToggleMastered={store.toggleVocabularyMastered}
            onDeleteWord={store.deleteVocabularyWord}
            onBrowseBooks={() => setView('browse')}
          />
        )}

        {view === 'detail' && selectedBook && (
          <BookDetailView
            book={selectedBook}
            isSaved={savedIds.has(selectedBook.id)}
            progressPercent={selectedLibraryEntry?.progressPercent}
            savedChapterIndex={selectedLibraryEntry?.currentChapterIndex || 0}
            relatedBooks={selectedBook.languages.includes('ar') ? arabicBooks : featuredBooks}
            savedIds={savedIds}
            onBack={() => setView(previousView)}
            onStartReading={handleStartReading}
            onStartAudio={handleStartAudio}
            onToggleSave={handleToggleSave}
            onSelectBook={openBookDetail}
            fetchReviews={store.fetchBookReviews}
            submitReview={store.submitBookReview}
          />
        )}

        {view === 'reader' && selectedBook && (
          <BookReaderView
            book={selectedBook}
            initialChapterIndex={readerStartChapter}
            notes={store.notes}
            savedVocabWords={savedVocabWords}
            isBookSaved={savedIds.has(selectedBook.id)}
            prefs={store.prefs}
            onUpdatePrefs={store.updatePreferences}
            onOpenSettings={() => setShowSettingsModal(true)}
            onBack={() => setView('detail')}
            onOpenAudio={(chIdx) => handleStartAudio(selectedBook, chIdx)}
            onUpdateProgress={(chIdx, totalChapters) =>
              store.saveLibraryEntry(
                selectedBook,
                chIdx >= totalChapters - 1 && totalChapters > 1 ? 'finished' : 'reading',
                chIdx,
                totalChapters
              )
            }
            onToggleSaveBook={() => handleToggleSave(selectedBook)}
            onAddNote={store.addReadingNote}
            onUpdateNote={store.updateReadingNote}
            onDeleteNote={store.deleteReadingNote}
            onSaveVocab={store.saveVocabularyWord}
          />
        )}

        {view === 'audio' && selectedBook && (
          <AudioPlayerView
            book={selectedBook}
            initialChapterIndex={readerStartChapter}
            onBack={() => setView('detail')}
            onSwitchToReader={(chIdx) => handleStartReading(selectedBook, chIdx)}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, hidden during immersive reading) */}
      {!isImmersiveMode && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-white/95 dark:bg-[#1C1916]/95 backdrop-blur-md border-t border-[#E6E0D4] dark:border-[#2C2721]"
        >
          <div className="h-14 grid grid-cols-5 items-center">
            {(
              [
                { id: 'discover', label: 'Discover', icon: Compass },
                { id: 'novels', label: 'Novels', icon: BookOpenText },
                { id: 'arabic', label: 'Arabic', icon: Languages },
                { id: 'browse', label: 'Browse', icon: Search },
                { id: 'library', label: 'Library', icon: Library },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id || (view === 'detail' && previousView === tab.id);
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setView(tab.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`flex flex-col items-center justify-center min-h-[44px] h-full transition-colors cursor-pointer ${
                    active ? 'text-[#C48332]' : 'text-[#6E675F] dark:text-[#A79E93]'
                  }`}
                >
                  <Icon className="w-[19px] h-[19px]" />
                  <span className="text-[10px] font-semibold tracking-tight mt-0.5 leading-none">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Reader Account & Cloud Sync Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#221F1B] border-t sm:border border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Reader Profile
              </h2>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                aria-label="Close profile dialog"
                className="p-1.5 text-[#6E675F] hover:text-[#1E1B18] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {store.user ? (
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28]">
                {store.user.photoURL ? (
                  <img
                    src={store.user.photoURL}
                    alt={store.user.displayName || 'Reader avatar'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#C48332] text-white flex items-center justify-center font-display font-semibold text-lg">
                    {(store.user.displayName || 'R')[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display font-semibold text-base text-[#1E1B18] dark:text-[#FAF8F4] truncate">
                    {store.user.displayName || 'R-Books Reader'}
                  </p>
                  <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">
                    {store.syncing ? 'Syncing library & notes...' : 'Cloud sync active'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] space-y-3">
                <p className="text-sm text-[#1E1B18] dark:text-[#FAF8F4] font-medium">
                  Sign in with Google to save your reading notes, highlights, and vocabulary across devices.
                </p>
                {store.authError && (
                  <p className="text-xs text-rose-600">{store.authError}</p>
                )}
                <button
                  type="button"
                  onClick={store.handleSignIn}
                  className="w-full h-11 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Continue with Google</span>
                </button>
              </div>
            )}

            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
              <div className="p-3 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28]">
                <p className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  {store.library.length}
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">Books</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28]">
                <p className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  {store.notes.length}
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">Notes</p>
              </div>
              <div className="p-3 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28]">
                <p className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  {store.vocabulary.length}
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">Words</p>
              </div>
            </div>

            {/* Global Theme Preference */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F0ECE3] dark:border-[#342F28]">
              <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Appearance Mode
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'sepia', label: 'Sepia', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => store.updatePreferences({ theme: item.id })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 border cursor-pointer ${
                        store.prefs.theme === item.id
                          ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                          : 'border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F]'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Links to Settings & Welcome Entrance */}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#F0ECE3] dark:border-[#342F28]">
              <button
                type="button"
                onClick={() => {
                  setShowAccountModal(false);
                  setShowSettingsModal(true);
                }}
                className="h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#C48332]" />
                <span>All Settings</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAccountModal(false);
                  setShowWelcome(true);
                }}
                className="h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#C48332]" />
                <span>Welcome Screen</span>
              </button>
            </div>

            <PWAInstallButton variant="panel" />

            {store.user && (
              <button
                type="button"
                onClick={async () => {
                  await store.handleSignOut();
                  setShowAccountModal(false);
                }}
                className="w-full h-11 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] text-xs font-semibold text-[#6E675F] hover:text-rose-600 flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Full Reading & App Settings Modal */}
      {showSettingsModal && (
        <SettingsModal
          prefs={store.prefs}
          onUpdatePrefs={store.updatePreferences}
          onResetPrefs={store.resetPreferences}
          onClose={() => setShowSettingsModal(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RBooksApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
