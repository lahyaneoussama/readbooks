import { useEffect, useState } from 'react';
import { BookOpenText, Search, X } from 'lucide-react';
import type { BookSummary } from '../types/book';
import { BookCard } from './BookCard';

interface NovelsViewProps {
  savedIds: Set<string>;
  onSelectBook: (book: BookSummary) => void;
  onToggleSave: (book: BookSummary) => void;
}

const LANG_FILTERS = [
  { id: 'all', label: 'All Novels' },
  { id: 'en', label: 'English Novels' },
  { id: 'ar', label: 'Arabic Riwayat · روايات' },
] as const;

const LEVEL_FILTERS = [
  { id: 'ALL-LEVELS', label: 'All Levels' },
  { id: 'A1', label: 'A1' },
  { id: 'A2', label: 'A2' },
  { id: 'B1', label: 'B1' },
  { id: 'B2', label: 'B2' },
] as const;

const GENRE_FILTERS = [
  'All',
  'Action',
  'Romance',
  'Comedy',
  'Mystery',
  'Adventure',
  'Fantasy',
  'Sci-Fi',
  'History',
  'Fiction',
  'Gothic',
];

export function NovelsView({ savedIds, onSelectBook, onToggleSave }: NovelsViewProps) {
  const [lang, setLang] = useState<'all' | 'en' | 'ar'>('all');
  const [level, setLevel] = useState('ALL-LEVELS');
  const [topic, setTopic] = useState('All');
  const [queryInput, setQueryInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams();
    params.set('collection', 'novels');
    params.set('lang', lang);
    if (level !== 'ALL-LEVELS') params.set('level', level);
    if (topic !== 'All') params.set('topic', topic);
    if (searchQuery.trim()) params.set('search', searchQuery.trim());

    fetch(`/api/books?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : { books: [] }))
      .then((data: { books?: BookSummary[] }) => {
        if (!cancelled) setBooks(data.books || []);
      })
      .catch(() => {
        if (!cancelled) setBooks([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lang, level, topic, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(queryInput.trim());
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-12">
      {/* Header Banner */}
      <section className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A86D24] dark:text-[#E2A856]">
              <BookOpenText className="w-4 h-4" />
              <span>Novels &amp; Riwayat Sanctuary</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Novels &amp; Arabic Riwayat
            </h1>
            <p className="text-sm text-[#6E675F] dark:text-[#A79E93] max-w-2xl">
              Explore full-length English novels from A1 to classic epics alongside beloved Arabic novels and tales — with instant tap-to-translate and notes.
            </p>
          </div>

          <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93] tabular-nums shrink-0">
            {loading ? 'Loading novels...' : `${books.length} novels ready to read`}
          </p>
        </div>

        {/* Search + Language Switcher */}
        <div className="flex flex-col lg:flex-row gap-3">
          <form onSubmit={handleSubmit} className="flex gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6E675F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                dir="auto"
                value={queryInput}
                onChange={(e) => {
                  setQueryInput(e.target.value);
                  if (!e.target.value.trim()) setSearchQuery('');
                }}
                placeholder="Search novel title, author, or رواية..."
                className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
              />
              {queryInput && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryInput('');
                    setSearchQuery('');
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E675F] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-1.5 bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-1 rounded-xl overflow-x-auto no-scrollbar">
            {LANG_FILTERS.map((item) => {
              const active = lang === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setLang(item.id);
                    if (item.id === 'ar') setLevel('ALL-LEVELS');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#C48332] text-white'
                      : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* CEFR Level + Genre Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-[#F0ECE3] dark:border-[#342F28]">
          {lang !== 'ar' && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {LEVEL_FILTERS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setLevel(lvl.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    level === lvl.id
                      ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                      : 'bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F] dark:text-[#A79E93]'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {GENRE_FILTERS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setTopic(g)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  topic === g
                    ? 'bg-[#FDF4E7] dark:bg-[#36291A] border border-[#C48332] text-[#A86D24] dark:text-[#E2A856]'
                    : 'border border-transparent text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Grid of Novels */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-[#EFEAE0] dark:bg-[#2C2721] animate-pulse" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-8 sm:p-10 text-center space-y-3">
          <BookOpenText className="w-9 h-9 text-[#C48332] mx-auto" />
          <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            No novels matched these filters
          </h2>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
            Try switching back to All Levels or clearing your search filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setLang('all');
              setLevel('ALL-LEVELS');
              setTopic('All');
              setQueryInput('');
              setSearchQuery('');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#C48332] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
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
      )}
    </div>
  );
}
