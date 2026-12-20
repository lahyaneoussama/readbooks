import { useEffect, useState } from 'react';
import { BookOpen, Search, Sparkles, X } from 'lucide-react';
import type { BookSummary } from '../types/book';
import { BookCard } from './BookCard';

interface ArabicBooksViewProps {
  savedIds: Set<string>;
  onSelectBook: (book: BookSummary) => void;
  onToggleSave: (book: BookSummary) => void;
}

const ARABIC_CATEGORIES = [
  { id: 'All', ar: 'الكل', en: 'All' },
  { id: 'Religion', ar: 'الدين والروحانيات', en: 'Religion' },
  { id: 'Action', ar: 'أكشن وبطولات', en: 'Action' },
  { id: 'Romance', ar: 'حب ورومانسية', en: 'Romance' },
  { id: 'Comedy', ar: 'كوميديا ونوادر', en: 'Comedy' },
  { id: 'History', ar: 'تاريخ وحضارة', en: 'History' },
  { id: 'Adventure', ar: 'مغامرات ورحلات', en: 'Adventure' },
  { id: 'Fiction', ar: 'روايات وقصص', en: 'Novels' },
  { id: 'Philosophy', ar: 'فكر وأدب', en: 'Philosophy' },
] as const;

const QUICK_ARABIC_TOPICS = ['رياض الصالحين', 'البخلاء', 'البداية والنهاية', 'الأجنحة المتكسرة', 'ألف ليلة', 'ابن خلدون'];

export function ArabicBooksView({ savedIds, onSelectBook, onToggleSave }: ArabicBooksViewProps) {
  const [topic, setTopic] = useState('All');
  const [queryInput, setQueryInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [books, setBooks] = useState<BookSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const params = new URLSearchParams();
    params.set('collection', 'arabic');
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
  }, [topic, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(queryInput.trim());
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-12">
      {/* Bilingual RTL Header */}
      <section className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-4 sm:space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5" dir="rtl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#A86D24] dark:text-[#E2A856]">
              <Sparkles className="w-4 h-4" />
              <span>المكتبة العربية الحرة · Arabic Literature</span>
            </div>
            <h1 className="font-arabic text-2xl sm:text-3xl font-bold text-[#1E1B18] dark:text-[#FAF8F4]">
              كتب وروايات عربية كاملة للقراءة
            </h1>
            <p className="text-sm text-[#6E675F] dark:text-[#A79E93] max-w-2xl leading-relaxed">
              اقرأ روائع الأدب العربي والروايات العالمية المترجمة مجاناً بالكامل، مع دعم تظليل الجمل، تدوين الملاحظات، والترجمة الفورية إلى الإنجليزية أو الفرنسية أو الدارجة.
            </p>
          </div>

          <p className="text-xs font-medium text-[#6E675F] dark:text-[#A79E93] tabular-nums shrink-0">
            {loading ? 'جاري التحميل...' : `${books.length} كتاب ورواية متاحة`}
          </p>
        </div>

        {/* Search Bar (RTL aware) */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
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
              placeholder="ابحث عن كتاب، رواية، أو مؤلف عربي (مثلاً: الأجنحة المتكسرة، المنفلوطي، البخلاء)..."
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
            className="h-11 px-6 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            بحث · Search
          </button>
        </form>

        {/* Quick Arabic Search Suggestions + Category Strip */}
        <div className="space-y-3 pt-1 border-t border-[#F0ECE3] dark:border-[#342F28]">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {ARABIC_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setTopic(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  topic === cat.id
                    ? 'bg-[#C48332] text-white'
                    : 'bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                }`}
              >
                <span>{cat.ar}</span>
                <span className="opacity-75 ml-1.5 text-[11px]">· {cat.en}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E675F] dark:text-[#A79E93]">
            <span>Popular Arabic Searches:</span>
            {QUICK_ARABIC_TOPICS.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQueryInput(term);
                  setSearchQuery(term);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-[#1E1B18] dark:text-[#FAF8F4] cursor-pointer"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Books Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-[#EFEAE0] dark:bg-[#2C2721] animate-pulse" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-8 sm:p-10 text-center space-y-3">
          <BookOpen className="w-9 h-9 text-[#C48332] mx-auto" />
          <h2 className="font-arabic text-xl font-bold text-[#1E1B18] dark:text-[#FAF8F4]">
            لم يتم العثور على كتب مطابقة
          </h2>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
            Try another Arabic title or reset filters to view all Arabic classics and novels.
          </p>
          <button
            type="button"
            onClick={() => {
              setTopic('All');
              setQueryInput('');
              setSearchQuery('');
            }}
            className="px-5 py-2.5 rounded-xl bg-[#C48332] text-white text-xs font-semibold cursor-pointer"
          >
            عرض كل الكتب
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
