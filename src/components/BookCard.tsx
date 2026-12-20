import { Bookmark } from 'lucide-react';
import type { BookSummary } from '../types/book';
import { BookCover } from './BookCover';

interface BookCardProps {
  book: BookSummary;
  isSaved?: boolean;
  progressPercent?: number;
  onSelect: (book: BookSummary) => void;
  onToggleSave?: (book: BookSummary) => void;
  compact?: boolean;
}

export function BookCard({
  book,
  isSaved = false,
  progressPercent,
  onSelect,
  onToggleSave,
  compact = false,
}: BookCardProps) {
  const authorName = book.authors.map((a) => a.name).join(', ');
  const isArabic = book.languages.includes('ar');

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#231E19] shadow-[0_10px_24px_-8px_rgba(30,27,24,0.28)] dark:shadow-[0_12px_28px_-8px_rgba(0,0,0,0.65)] ring-1 ring-black/8 dark:ring-white/10 transition-transform duration-200 group-hover:-translate-y-1">
        <button
          type="button"
          onClick={() => onSelect(book)}
          className="w-full h-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C48332] cursor-pointer"
          aria-label={`Open ${book.title}`}
        >
          <BookCover
            bookId={book.id}
            title={book.title}
            author={authorName}
            category={book.category}
            level={book.level}
            languages={book.languages}
            coverUrl={book.coverUrl}
            isNovel={book.isNovel}
            size="md"
          />
        </button>

        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(book);
            }}
            aria-label={isSaved ? 'Remove from library' : 'Save to library'}
            className={`absolute top-2 right-2 z-20 min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] rounded-full flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
              isSaved
                ? 'bg-[#C48332] border-[#E2A856] text-white'
                : 'bg-[#181512]/55 border-white/20 text-white hover:bg-[#181512]/80'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        )}

        {typeof progressPercent === 'number' && progressPercent > 0 && (
          <div className="absolute bottom-0 left-0 right-0 z-20 h-1 bg-black/40">
            <div
              className="h-full bg-[#C48332] transition-all"
              style={{ width: `${Math.min(100, progressPercent)}%` }}
            />
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onSelect(book)}
        className={`w-full text-left cursor-pointer ${compact ? 'pt-2 px-0.5' : 'pt-2.5 px-0.5'}`}
      >
        <div className="space-y-0.5" dir="auto">
          <h3
            className={`font-semibold text-[#1E1B18] dark:text-[#FAF8F4] text-[13px] sm:text-sm leading-[1.3] [text-wrap:balance] line-clamp-2 group-hover:text-[#A86D24] dark:group-hover:text-[#E2A856] transition-colors ${
              isArabic ? 'font-arabic' : 'font-ui'
            }`}
          >
            {book.title}
          </h3>
          <p className="text-[11px] sm:text-xs text-[#6E675F] dark:text-[#A79E93] truncate">
            {authorName}
          </p>
          <p className="text-[10px] sm:text-[11px] text-[#8E867D] dark:text-[#8E857B] truncate tabular-nums">
            {isArabic
              ? `${book.isNovel ? 'رواية' : 'عربي'} · ${book.estimatedPages}p`
              : `${book.level ? `${book.level} · ` : ''}${book.category} · ${book.estimatedPages}p`}
          </p>
        </div>
      </button>
    </article>
  );
}
