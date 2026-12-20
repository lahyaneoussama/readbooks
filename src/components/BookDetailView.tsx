import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Clock,
  Headphones,
  Loader2,
  MessageSquarePlus,
  Star,
} from 'lucide-react';
import type { BookReview, BookSummary, BookTextData } from '../types/book';
import { BookCard } from './BookCard';
import { BookCover } from './BookCover';

interface BookDetailViewProps {
  book: BookSummary;
  isSaved: boolean;
  progressPercent?: number;
  savedChapterIndex?: number;
  relatedBooks: BookSummary[];
  savedIds: Set<string>;
  onBack: () => void;
  onStartReading: (book: BookSummary, chapterIndex?: number) => void;
  onStartAudio: (book: BookSummary, chapterIndex?: number) => void;
  onToggleSave: (book: BookSummary) => void;
  onSelectBook: (book: BookSummary) => void;
  fetchReviews: (bookId: string) => Promise<BookReview[]>;
  submitReview: (bookId: string, rating: number, comment: string) => Promise<BookReview>;
}

export function BookDetailView({
  book,
  isSaved,
  progressPercent,
  savedChapterIndex = 0,
  relatedBooks,
  savedIds,
  onBack,
  onStartReading,
  onStartAudio,
  onToggleSave,
  onSelectBook,
  fetchReviews,
  submitReview,
}: BookDetailViewProps) {
  const [detail, setDetail] = useState<BookSummary>(book);
  const [activeTab, setActiveTab] = useState<'about' | 'chapters' | 'reviews'>('about');
  const [textData, setTextData] = useState<BookTextData | null>(null);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [reviews, setReviews] = useState<BookReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [newRating, setNewRating] = useState(5);
  const [newComment, setNewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    setDetail(book);
    setTextData(null);
    setActiveTab('about');
    let cancelled = false;

    fetch(`/api/books/${book.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: BookSummary | null) => {
        if (data && !cancelled) setDetail(data);
      })
      .catch(() => {});

    setLoadingReviews(true);
    fetchReviews(book.id)
      .then((list) => {
        if (!cancelled) setReviews(list);
      })
      .finally(() => {
        if (!cancelled) setLoadingReviews(false);
      });

    return () => {
      cancelled = true;
    };
  }, [book, fetchReviews]);

  const loadChapters = async () => {
    if (textData || loadingChapters) return;
    setLoadingChapters(true);
    try {
      const res = await fetch(`/api/books/${book.id}/text`);
      if (res.ok) {
        const data = (await res.json()) as BookTextData;
        setTextData(data);
      }
    } finally {
      setLoadingChapters(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'chapters') {
      loadChapters();
    }
  }, [activeTab]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmittingReview(true);
    try {
      const created = await submitReview(book.id, newRating, newComment.trim());
      setReviews((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setNewComment('');
      setShowReviewForm(false);
    } finally {
      setSubmittingReview(false);
    }
  };

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : '4.8';

  const authorText = detail.authors.map((a) => a.name).join(', ');
  const isArabicBook = detail.languages.includes('ar');

  return (
    <div className="space-y-8 pb-16">
      {/* Top Back Bar */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] transition-colors cursor-pointer min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Library</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleSave(detail)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${
            isSaved
              ? 'bg-[#FDF4E7] dark:bg-[#36291A] border-[#C48332] text-[#A86D24] dark:text-[#E2A856]'
              : 'bg-white dark:bg-[#221F1B] border-[#E6E0D4] dark:border-[#342F28] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
          <span>{isSaved ? 'Saved in Library' : 'Save Book'}</span>
        </button>
      </div>

      {/* Main Book Detail Header */}
      <section className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl sm:rounded-3xl p-4 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-8 items-start">
          {/* Book Cover */}
          <div className="md:col-span-4 lg:col-span-3 flex justify-center">
            <div className="w-40 sm:w-48 md:w-full aspect-[2/3] rounded-xl overflow-hidden shadow-[0_12px_28px_-8px_rgba(30,27,24,0.3)] ring-1 ring-black/10 dark:ring-white/15 bg-[#231E19]">
              <BookCover
                bookId={detail.id}
                title={detail.title}
                author={authorText}
                category={detail.category}
                level={detail.level}
                languages={detail.languages}
                coverUrl={detail.coverUrl}
                isNovel={detail.isNovel}
                size="lg"
              />
            </div>
          </div>

          {/* Book Info & CTAs */}
          <div className="md:col-span-8 lg:col-span-9 space-y-6">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                {isArabicBook && (
                  <>
                    <span className="font-semibold text-[#A86D24] dark:text-[#E2A856]">العربية · Arabic</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856]">{detail.category}</span>
                <span aria-hidden="true">·</span>
                <span>~{textData?.estimatedPages || detail.estimatedPages} pages</span>
                <span aria-hidden="true">·</span>
                <span>{detail.downloadCount.toLocaleString()} readers</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">Free Full Edition</span>
              </div>

              <h1
                dir="auto"
                className={`text-3xl sm:text-4xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4] leading-tight [text-wrap:balance] ${
                  isArabicBook ? 'font-arabic' : 'font-display'
                }`}
              >
                {detail.title}
              </h1>

              <p dir="auto" className="text-base text-[#6E675F] dark:text-[#A79E93]">
                by <span className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">{authorText}</span>
              </p>

              <div className="flex items-center gap-3 pt-1">
                <div className="flex items-center gap-1 text-[#C48332]">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(Number(averageRating)) ? 'fill-current' : 'opacity-30'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-semibold text-[#1E1B18] dark:text-[#FAF8F4] tabular-nums">
                  {averageRating}
                </span>
                <span className="text-xs text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                  ({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            </div>

            {typeof progressPercent === 'number' && progressPercent > 0 && (
              <div className="bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl p-3.5 space-y-2 max-w-md">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium text-[#1E1B18] dark:text-[#FAF8F4]">
                    Reading Progress · Chapter {savedChapterIndex + 1}
                  </span>
                  <span className="font-semibold text-[#A86D24] dark:text-[#E2A856]">{progressPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#E6E0D4] dark:bg-[#342F28] overflow-hidden">
                  <div className="h-full bg-[#C48332]" style={{ width: `${progressPercent}%` }} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => onStartReading(detail, savedChapterIndex)}
                className="h-12 px-6 sm:px-7 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>{progressPercent && progressPercent > 0 ? 'Continue Reading' : 'Read Book'}</span>
              </button>

              <button
                type="button"
                onClick={() => onStartAudio(detail, savedChapterIndex)}
                className="h-12 px-6 rounded-xl bg-[#FAF8F4] dark:bg-[#2C2721] border border-[#E6E0D4] dark:border-[#3E3830] hover:border-[#C48332] text-[#1E1B18] dark:text-[#FAF8F4] text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <Headphones className="w-4 h-4 text-[#C48332]" />
                <span>Listen (Read-Aloud)</span>
              </button>
            </div>

            {/* Detail Section Tabs */}
            <div className="pt-4 border-t border-[#F0ECE3] dark:border-[#342F28]">
              <div className="flex items-center gap-1 sm:gap-2 bg-[#FAF8F4] dark:bg-[#181614] p-1 rounded-xl w-full sm:w-fit">
                {(['about', 'chapters', 'reviews'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`flex-1 sm:flex-initial min-h-[38px] px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-colors capitalize whitespace-nowrap cursor-pointer ${
                      activeTab === tab
                        ? 'bg-white dark:bg-[#2C2721] text-[#1E1B18] dark:text-[#FAF8F4] shadow-sm'
                        : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4]'
                    }`}
                  >
                    {tab === 'about' ? 'About Book' : tab === 'chapters' ? 'Chapters' : `Reviews (${reviews.length})`}
                  </button>
                ))}
              </div>

              <div className="mt-6">
                {activeTab === 'about' && (
                  <div className="space-y-5">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mb-2">
                        Synopsis
                      </h2>
                      <p
                        dir="auto"
                        className={`text-[15px] text-[#4A453F] dark:text-[#CFC7BD] leading-relaxed whitespace-pre-line max-w-3xl ${
                          isArabicBook ? 'font-arabic text-base' : ''
                        }`}
                      >
                        {detail.synopsis || 'Loading editorial synopsis...'}
                      </p>
                    </div>

                    {detail.subjects.length > 0 && (
                      <div className="pt-2">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6E675F] dark:text-[#A79E93] mb-1.5">
                          Subjects & Themes
                        </h3>
                        <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
                          {detail.subjects.slice(0, 6).join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'chapters' && (
                  <div className="space-y-3">
                    {loadingChapters ? (
                      <div className="flex items-center gap-3 py-8 text-sm text-[#6E675F] dark:text-[#A79E93]">
                        <Loader2 className="w-4 h-4 animate-spin text-[#C48332]" />
                        <span>Extracting full chapters from book edition...</span>
                      </div>
                    ) : textData && textData.chapters.length > 0 ? (
                      <div className="divide-y divide-[#F0ECE3] dark:divide-[#342F28] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl overflow-hidden">
                        {textData.chapters.map((ch) => (
                          <button
                            key={ch.index}
                            type="button"
                            onClick={() => onStartReading(detail, ch.index)}
                            className="w-full flex items-center justify-between gap-4 px-5 py-4 bg-white dark:bg-[#221F1B] hover:bg-[#FAF8F4] dark:hover:bg-[#2C2721] text-left transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs text-[#A86D24] dark:text-[#E2A856] font-semibold tabular-nums">
                                Chapter {ch.index + 1}
                              </p>
                              <p
                                dir="auto"
                                className={`font-medium text-sm text-[#1E1B18] dark:text-[#FAF8F4] truncate mt-0.5 ${
                                  isArabicBook ? 'font-arabic' : 'font-display'
                                }`}
                              >
                                {ch.title}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-[#6E675F] dark:text-[#A79E93] shrink-0 tabular-nums">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{ch.readMinutes} min</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-[#6E675F] py-4">
                        Click Read Book to open the complete edition.
                      </p>
                    )}
                  </div>
                )}

                {activeTab === 'reviews' && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between gap-4">
                      <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
                        Share your thoughts on this English classic with other readers.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowReviewForm((v) => !v)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquarePlus className="w-4 h-4" />
                        <span>{showReviewForm ? 'Cancel' : 'Add Review'}</span>
                      </button>
                    </div>

                    {showReviewForm && (
                      <form
                        onSubmit={handleReviewSubmit}
                        className="p-5 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] space-y-4"
                      >
                        <div>
                          <label className="block text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mb-2">
                            Your Rating
                          </label>
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setNewRating(star)}
                                aria-label={`Rate ${star} stars`}
                                className="p-1 cursor-pointer"
                              >
                                <Star
                                  className={`w-6 h-6 transition-colors ${
                                    star <= newRating ? 'text-[#C48332] fill-current' : 'text-[#CFC7BD]'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] mb-1.5">
                            Detailed Review
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            placeholder="Write what you loved about the story, style, or vocabulary..."
                            className="w-full p-3 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {submittingReview ? 'Publishing...' : 'Submit Review'}
                        </button>
                      </form>
                    )}

                    {loadingReviews ? (
                      <p className="text-sm text-[#6E675F]">Loading reviews...</p>
                    ) : reviews.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-center">
                        <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
                          No reviews yet. Be the first reader to review {detail.title}.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="p-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4]">
                                {rev.authorName}
                              </span>
                              <div className="flex items-center gap-0.5 text-[#C48332]">
                                {[1, 2, 3, 4, 5].map((s) => (
                                  <Star
                                    key={s}
                                    className={`w-3.5 h-3.5 ${s <= rev.rating ? 'fill-current' : 'opacity-25'}`}
                                  />
                                ))}
                              </div>
                            </div>
                            <p className="text-sm text-[#4A453F] dark:text-[#CFC7BD] leading-relaxed">
                              {rev.comment}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* You May Like This */}
      {relatedBooks.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            You May Also Like
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-5">
            {relatedBooks
              .filter((b) => b.id !== detail.id)
              .slice(0, 5)
              .map((rel) => (
                <BookCard
                  key={rel.id}
                  book={rel}
                  isSaved={savedIds.has(rel.id)}
                  onSelect={onSelectBook}
                  onToggleSave={onToggleSave}
                  compact
                />
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
