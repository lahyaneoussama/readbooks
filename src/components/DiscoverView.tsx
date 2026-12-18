import { useState } from 'react';
import { ArrowRight, BookOpen, ChevronRight, GraduationCap, Search, Sparkles } from 'lucide-react';
import type { BookSummary, LibraryEntry } from '../types/book';
import { BookCard } from './BookCard';

interface DiscoverViewProps {
  featuredBooks: BookSummary[];
  gradedBooks: BookSummary[];
  epicBooks: BookSummary[];
  novelBooks: BookSummary[];
  arabicBooks: BookSummary[];
  categoryBooks: BookSummary[];
  selectedCategory: string;
  selectedLevel: string;
  loadingFeatured: boolean;
  loadingCategory: boolean;
  activeContinueBook?: LibraryEntry;
  savedIds: Set<string>;
  onSelectCategory: (cat: string) => void;
  onSelectLevel: (level: string) => void;
  onSelectBook: (book: BookSummary) => void;
  onContinueReading: (entry: LibraryEntry) => void;
  onToggleSave: (book: BookSummary) => void;
  onQuickSearch: (term: string) => void;
  onOpenBrowse: () => void;
  onOpenNovels: () => void;
  onOpenArabic: () => void;
}

const LEVELS = [
  { id: 'ALL-LEVELS', label: 'All Levels (A1–B2)' },
  { id: 'A1', label: 'A1 · Beginner' },
  { id: 'A2', label: 'A2 · Elementary' },
  { id: 'B1', label: 'B1 · Intermediate' },
  { id: 'B2', label: 'B2 · Upper-Int' },
];

const CATEGORIES = [
  'All',
  'Fiction',
  'Mystery',
  'Adventure',
  'Romance',
  'Philosophy',
  'Sci-Fi',
  'History',
  'Poetry',
];

const FEATURED_AUTHORS = [
  { name: 'Jane Austen', era: '1775–1817', specialty: 'Social Realism' },
  { name: 'Charles Dickens', era: '1812–1870', specialty: 'Victorian Classics' },
  { name: 'Fyodor Dostoevsky', era: '1821–1881', specialty: 'Psychological Novels' },
  { name: 'Arthur Conan Doyle', era: '1859–1930', specialty: 'Detective Mystery' },
  { name: 'Victor Hugo', era: '1802–1885', specialty: 'Epic Drama' },
  { name: 'Leo Tolstoy', era: '1828–1910', specialty: 'Literary Epics' },
];

export function DiscoverView({
  featuredBooks,
  gradedBooks,
  epicBooks,
  novelBooks,
  arabicBooks,
  categoryBooks,
  selectedCategory,
  selectedLevel,
  loadingFeatured,
  loadingCategory,
  activeContinueBook,
  savedIds,
  onSelectCategory,
  onSelectLevel,
  onSelectBook,
  onContinueReading,
  onToggleSave,
  onQuickSearch,
  onOpenBrowse,
  onOpenNovels,
  onOpenArabic,
}: DiscoverViewProps) {
  const [heroQuery, setHeroQuery] = useState('');

  const handleHeroSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (heroQuery.trim()) {
      onQuickSearch(heroQuery.trim());
    } else {
      onOpenBrowse();
    }
  };

  const filteredGraded =
    selectedLevel === 'ALL-LEVELS'
      ? gradedBooks
      : gradedBooks.filter((b) => b.level === selectedLevel);

  return (
    <div className="space-y-8 sm:space-y-12 pb-12">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-0 lg:gap-6 items-stretch bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl overflow-hidden">
        <div className="lg:col-span-7 p-4 sm:p-8 lg:p-10 flex flex-col justify-between gap-4 sm:gap-6">
          <div className="space-y-2.5 sm:space-y-4">
            <p className="text-[11px] sm:text-xs font-medium tracking-wider uppercase text-[#A86D24] dark:text-[#E2A856]">
              Free English &amp; Arabic Sanctuary
            </p>
            <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] leading-[1.15] [text-wrap:balance]">
              Reading Is A Conversation — From A1 to Classic Epics
            </h1>
            <p className="text-xs sm:text-base text-[#6E675F] dark:text-[#A79E93] max-w-xl leading-relaxed">
              Read real English books matched to your level (A1–B2), dive into Novels (Riwayat) or Arabic Classics, and tap any word for instant definitions, translation, and notes.
            </p>
          </div>

          <form onSubmit={handleHeroSubmit} className="flex flex-col sm:flex-row gap-2 sm:gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6E675F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={heroQuery}
                onChange={(e) => setHeroQuery(e.target.value)}
                placeholder="Search any English or Arabic book..."
                className="w-full h-11 sm:h-12 pl-10 pr-4 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] placeholder:text-[#8E867D] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
              />
            </div>
            <button
              type="submit"
              className="h-11 sm:h-12 px-5 sm:px-6 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Start Reading</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {activeContinueBook && (
            <div className="pt-3.5 border-t border-[#F0ECE3] dark:border-[#342F28] flex items-center justify-between gap-3">
              <div className="min-w-0" dir="auto">
                <p className="text-[11px] sm:text-xs text-[#6E675F] dark:text-[#A79E93]">Continue where you left off</p>
                <p className="font-display font-semibold text-xs sm:text-sm text-[#1E1B18] dark:text-[#FAF8F4] truncate">
                  {activeContinueBook.title} · Ch {activeContinueBook.currentChapterIndex + 1} ({activeContinueBook.progressPercent}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onContinueReading(activeContinueBook)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FAF8F4] dark:bg-[#2C2721] border border-[#E6E0D4] dark:border-[#3E3830] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Resume
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 relative min-h-[160px] sm:min-h-[240px] lg:min-h-full">
          <img
            src="/src/assets/images/hero_reading_sanctuary_1797605234246.jpg"
            alt="Stack of classic English hardcover novels in warm morning light"
            className="w-full h-full object-cover lg:absolute lg:inset-0"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent flex items-end p-4 sm:p-6">
            <div className="text-white">
              <p className="text-[11px] sm:text-xs tracking-wide uppercase text-amber-200/90">A1 – C1 Real Books</p>
              <p className="font-display text-sm sm:text-lg font-medium mt-0.5">
                Complete Unabridged Editions
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Graded English Books Section (A1 to B2) */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#A86D24] dark:text-[#E2A856]">
              <GraduationCap className="w-4 h-4" />
              <span>Graded English Library</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
              Books by English Level (A1 – B2)
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenBrowse}
            className="text-xs sm:text-sm font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <span>Explore All Levels</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {LEVELS.map((lvl) => {
            const active = selectedLevel === lvl.id;
            return (
              <button
                key={lvl.id}
                type="button"
                onClick={() => onSelectLevel(lvl.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#C48332] text-white'
                    : 'bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                }`}
              >
                {lvl.label}
              </button>
            );
          })}
        </div>

        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
          {filteredGraded.slice(0, 15).map((book) => (
            <div
              key={book.id}
              className="w-[43vw] min-w-[146px] max-w-[180px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none flex flex-col"
            >
              <BookCard
                book={book}
                isSaved={savedIds.has(book.id)}
                onSelect={onSelectBook}
                onToggleSave={onToggleSave}
                compact
              />
            </div>
          ))}
        </div>
      </section>

      {/* Category Filter Strip + Filtered Books */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Browse by Genre
            </h2>
            <p className="text-xs sm:text-sm text-[#6E675F] dark:text-[#A79E93] mt-0.5">
              Tap a genre to explore thousands of free English books
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                    : 'bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {loadingCategory || (selectedCategory === 'All' && loadingFeatured) ? (
          <div className="flex overflow-x-auto no-scrollbar gap-3 -mx-3 px-3 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="w-[43vw] min-w-[146px] shrink-0 sm:w-auto sm:min-w-0 aspect-[3/4] rounded-2xl bg-[#EFEAE0] dark:bg-[#2C2721] animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
            {(selectedCategory === 'All' ? featuredBooks : categoryBooks).slice(0, 15).map((book) => (
              <div
                key={book.id}
                className="w-[43vw] min-w-[146px] max-w-[180px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none flex flex-col"
              >
                <BookCard
                  book={book}
                  isSaved={savedIds.has(book.id)}
                  onSelect={onSelectBook}
                  onToggleSave={onToggleSave}
                  compact
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Epic & Long Novels Section */}
      <section className="space-y-4 sm:space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#A86D24] dark:text-[#E2A856]">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Big Books & Unabridged Epics</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
              Long Novels for Deep Reading
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenBrowse}
            className="text-xs sm:text-sm font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>See All</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
          {epicBooks.slice(0, 15).map((book) => (
            <div
              key={book.id}
              className="w-[43vw] min-w-[146px] max-w-[180px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none flex flex-col"
            >
              <BookCard
                book={book}
                isSaved={savedIds.has(book.id)}
                onSelect={onSelectBook}
                onToggleSave={onToggleSave}
                compact
              />
            </div>
          ))}
        </div>
      </section>

      {/* Novels & Riwayat Spotlight Section */}
      {novelBooks.length > 0 && (
        <section className="space-y-4 sm:space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#A86D24] dark:text-[#E2A856]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Novels &amp; Riwayat · روايات عالمية وعربية</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
                Featured Novels &amp; Stories
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenNovels}
              className="text-xs sm:text-sm font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <span>All Novels</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
            {novelBooks.slice(0, 10).map((book) => (
              <div
                key={book.id}
                className="w-[43vw] min-w-[146px] max-w-[180px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none flex flex-col"
              >
                <BookCard
                  book={book}
                  isSaved={savedIds.has(book.id)}
                  onSelect={onSelectBook}
                  onToggleSave={onToggleSave}
                  compact
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Arabic Library Spotlight Section */}
      {arabicBooks.length > 0 && (
        <section className="space-y-4 sm:space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-[#A86D24] dark:text-[#E2A856]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>المكتبة العربية · Arabic Books &amp; Novels</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
                Arabic Classics &amp; Riwayat
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenArabic}
              className="text-xs sm:text-sm font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <span>Explore Arabic</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex overflow-x-auto no-scrollbar snap-x snap-mandatory gap-3 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-5">
            {arabicBooks.slice(0, 10).map((book) => (
              <div
                key={book.id}
                className="w-[43vw] min-w-[146px] max-w-[180px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:max-w-none flex flex-col"
              >
                <BookCard
                  book={book}
                  isSaved={savedIds.has(book.id)}
                  onSelect={onSelectBook}
                  onToggleSave={onToggleSave}
                  compact
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Classic Authors */}
      <section className="space-y-4 sm:space-y-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#A86D24] dark:text-[#E2A856]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Literary Masters</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mt-0.5">
            Explore by Famous Authors
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {FEATURED_AUTHORS.map((author) => {
            const initials = author.name
              .split(' ')
              .map((n) => n[0])
              .slice(0, 2)
              .join('');
            return (
              <button
                key={author.name}
                type="button"
                onClick={() => onQuickSearch(author.name)}
                className="flex items-center justify-between gap-3.5 p-4 rounded-2xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-left transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856] font-display font-semibold flex items-center justify-center shrink-0 text-sm">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-semibold text-sm sm:text-base text-[#1E1B18] dark:text-[#FAF8F4] truncate group-hover:text-[#A86D24] transition-colors">
                      {author.name}
                    </p>
                    <p className="text-xs text-[#6E675F] dark:text-[#A79E93] truncate">
                      {author.specialty} · {author.era}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6E675F] shrink-0" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
