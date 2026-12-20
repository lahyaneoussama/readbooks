import { useEffect, useState } from 'react';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import type { BookSummary } from '../types/book';
import { BookCard } from './BookCard';

interface BrowseViewProps {
  initialQuery?: string;
  initialLevel?: string;
  savedIds: Set<string>;
  onSelectBook: (book: BookSummary) => void;
  onToggleSave: (book: BookSummary) => void;
}

const POPULAR_SEARCHES = [
  'As a Man Thinketh',
  'Science of Getting Rich',
  'Great Gatsby',
  'Roger Ackroyd',
  'Sherlock Holmes',
  'The Art of War',
  'Meditations',
  'The Prophet',
];

const ERAS = [
  { id: '', label: 'All Eras' },
  { id: 'modern', label: '20th Century' },
  { id: 'classic', label: 'Timeless Classics' },
  { id: 'ancient', label: 'Ancient & Heritage' },
];

const LEVELS = [
  { id: '', label: 'All Books' },
  { id: 'A1', label: 'A1 Beginner' },
  { id: 'A2', label: 'A2 Elementary' },
  { id: 'B1', label: 'B1 Intermediate' },
  { id: 'B2', label: 'B2 Upper-Int' },
];

const TOPICS = [
  'All',
  'Self-Help',
  'Action',
  'Romance',
  'Mystery',
  'Philosophy',
  'Religion',
  'Comedy',
  'History',
  'Adventure',
  'Sci-Fi',
  'Fantasy',
  'Fiction',
  'Poetry',
];

export function BrowseView({
  initialQuery = '',
  initialLevel = '',
  savedIds,
  onSelectBook,
  onToggleSave,
}: BrowseViewProps) {
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [selectedLevel, setSelectedLevel] = useState(initialLevel);
  const [selectedEra, setSelectedEra] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [sortBy, setSortBy] = useState<'popular' | 'ascending'>('popular');
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(initialQuery);
    setActiveQuery(initialQuery);
    setPage(1);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedLevel(initialLevel);
    setPage(1);
  }, [initialLevel]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (page === 1) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(page),
          sort: sortBy,
        });
        if (activeQuery) params.set('search', activeQuery);
        if (selectedTopic !== 'All') params.set('topic', selectedTopic);
        if (selectedLevel) params.set('level', selectedLevel);
        if (selectedEra) params.set('era', selectedEra);

        const res = await fetch(`/api/books?${params.toString()}`);
        if (!res.ok) throw new Error('Unable to load books from catalog.');
        const data = (await res.json()) as {
          books: BookSummary[];
          count: number;
          next: string | null;
        };

        if (!cancelled) {
          setBooks((prev) => (page === 1 ? data.books : [...prev, ...data.books]));
          setTotalCount(data.count);
          setHasNext(Boolean(data.next));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to search catalog.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [activeQuery, selectedLevel, selectedEra, selectedTopic, sortBy, page]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveQuery(searchInput.trim());
  };

  const handleQuickTerm = (term: string) => {
    setSearchInput(term);
    setActiveQuery(term);
    setSelectedLevel('');
    setPage(1);
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-12">
      <section className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Browse English Books
            </h1>
            <p className="text-xs sm:text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 tabular-nums">
              {totalCount > 0
                ? `${totalCount.toLocaleString()} real English books available free`
                : 'Search across A1–B2 learners and thousands of classic novels'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#6E675F]" />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as 'popular' | 'ascending');
                setPage(1);
              }}
              aria-label="Sort books"
              className="h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
            >
              <option value="popular">Most Popular</option>
              <option value="ascending">Catalog Order</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6E675F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title, author, or subject..."
              className="w-full h-11 sm:h-12 pl-10 pr-10 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] placeholder:text-[#8E867D] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveQuery('');
                  setPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#6E675F] hover:text-[#1E1B18] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="h-11 sm:h-12 px-6 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Search Catalog
          </button>
        </form>

        {/* CEFR English Level Filters */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">English Level</p>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {LEVELS.map((lvl) => (
              <button
                key={lvl.id || 'all'}
                type="button"
                onClick={() => {
                  setSelectedLevel(lvl.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedLevel === lvl.id
                    ? 'bg-[#C48332] text-white'
                    : 'bg-[#FAF8F4] dark:bg-[#2C2721] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
                }`}
              >
                {lvl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Era Filters (Ancient, Classic, 20th Century) */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">Era & Period</p>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {ERAS.map((eraItem) => (
              <button
                key={eraItem.id || 'all-eras'}
                type="button"
                onClick={() => {
                  setSelectedEra(eraItem.id);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedEra === eraItem.id
                    ? 'bg-[#C48332] text-white'
                    : 'bg-[#FAF8F4] dark:bg-[#2C2721] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4]'
                }`}
              >
                {eraItem.label}
              </button>
            ))}
          </div>
        </div>

        {/* Popular Searches */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93]">Quick Picks</p>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {POPULAR_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => handleQuickTerm(term)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeQuery.toLowerCase() === term.toLowerCase()
                    ? 'bg-[#C48332] text-white'
                    : 'bg-[#FAF8F4] dark:bg-[#2C2721] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                }`}
              >
                {term}
              </button>
            ))}
          </div>
        </div>

        {/* Genre Filters */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          {TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setSelectedTopic(topic);
                setPage(1);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedTopic === topic
                  ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                  : 'bg-[#FAF8F4] dark:bg-[#2C2721] text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
              }`}
            >
              {topic}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-[#EFEAE0] dark:bg-[#2C2721] animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-6 sm:p-8 text-center">
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mb-4">{error}</p>
          <button
            type="button"
            onClick={() => setPage((p) => p)}
            className="px-4 py-2 rounded-xl bg-[#C48332] text-white text-sm font-semibold cursor-pointer"
          >
            Try Again
          </button>
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-8 sm:p-10 text-center">
          <p className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            No matching books found
          </p>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1">
            Try clearing filters or searching another English title or author.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-5">
            {books.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                isSaved={savedIds.has(book.id)}
                onSelect={onSelectBook}
                onToggleSave={onToggleSave}
                compact
              />
            ))}
          </div>

          {hasNext && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => setPage((p) => p + 1)}
                className="px-8 py-3 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-sm font-semibold text-[#1E1B18] dark:text-[#FAF8F4] transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loadingMore ? 'Loading More Books...' : 'Load More Books'}</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
