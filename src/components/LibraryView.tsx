import { useState } from 'react';
import { BookMarked, BookOpen, Bookmark, NotebookPen, Trash2 } from 'lucide-react';
import type { LibraryEntry, ReadingNote, VocabularyWord } from '../types/book';
import { BookCover } from './BookCover';
import { VocabularyView } from './VocabularyView';

interface LibraryViewProps {
  library: LibraryEntry[];
  notes: ReadingNote[];
  vocabulary: VocabularyWord[];
  onOpenBook: (entry: LibraryEntry) => void;
  onRemoveBook: (bookId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onToggleMastered: (id: string) => void;
  onDeleteWord: (id: string) => void;
  onBrowseBooks: () => void;
}

export function LibraryView({
  library,
  notes,
  vocabulary,
  onOpenBook,
  onRemoveBook,
  onDeleteNote,
  onToggleMastered,
  onDeleteWord,
  onBrowseBooks,
}: LibraryViewProps) {
  const [tab, setTab] = useState<'books' | 'notes' | 'vocabulary'>('books');
  const [filter, setFilter] = useState<'all' | 'reading' | 'saved' | 'finished'>('all');

  const filteredBooks = library.filter((item) => (filter === 'all' ? true : item.status === filter));

  return (
    <div className="space-y-8 pb-12">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            My Reading Library
          </h1>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 tabular-nums">
            {library.length} saved books · {notes.length} highlights &amp; notes · {vocabulary.length} words
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl w-fit overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setTab('books')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'books'
                ? 'bg-[#C48332] text-white'
                : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>Books ({library.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'notes'
                ? 'bg-[#C48332] text-white'
                : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
            }`}
          >
            <NotebookPen className="w-3.5 h-3.5" />
            <span>Notes ({notes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('vocabulary')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'vocabulary'
                ? 'bg-[#C48332] text-white'
                : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>Vocabulary ({vocabulary.length})</span>
          </button>
        </div>
      </section>

      {tab === 'books' ? (
        <>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['all', 'reading', 'saved', 'finished'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  filter === f
                    ? 'bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18]'
                    : 'bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F] dark:text-[#A79E93]'
                }`}
              >
                {f === 'all' ? 'All Books' : f}
              </button>
            ))}
          </div>

          {filteredBooks.length === 0 ? (
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-12 text-center space-y-4">
              <BookOpen className="w-10 h-10 text-[#C48332] mx-auto" />
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Your shelf is ready for its first book
                </h2>
                <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1">
                  Open or bookmark any English or Arabic book to track your chapters and progress automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={onBrowseBooks}
                className="px-6 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold cursor-pointer"
              >
                Browse Free Books
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBooks.map((entry) => (
                <div
                  key={entry.bookId}
                  className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-4 flex gap-4 items-stretch"
                >
                  <button
                    type="button"
                    onClick={() => onOpenBook(entry)}
                    className="w-20 aspect-[2/3] rounded-lg overflow-hidden bg-[#231E19] shadow-sm ring-1 ring-black/10 dark:ring-white/10 shrink-0 cursor-pointer"
                  >
                    <BookCover
                      bookId={entry.bookId}
                      title={entry.title}
                      author={entry.author}
                      languages={entry.bookId.startsWith('ar_') || /[\u0600-\u06FF]/.test(entry.title) ? ['ar'] : ['en']}
                      size="xs"
                    />
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div dir="auto">
                      <button
                        type="button"
                        onClick={() => onOpenBook(entry)}
                        className="font-display font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4] line-clamp-2 text-left hover:text-[#A86D24] cursor-pointer"
                      >
                        {entry.title}
                      </button>
                      <p className="text-xs text-[#6E675F] dark:text-[#A79E93] truncate mt-0.5">
                        {entry.author}
                      </p>
                    </div>

                    <div className="space-y-2 mt-3">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-[#6E675F] dark:text-[#A79E93]">
                          Ch {entry.currentChapterIndex + 1}/{entry.totalChapters}
                        </span>
                        <span className="font-semibold text-[#A86D24] dark:text-[#E2A856]">
                          {entry.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EFEAE0] dark:bg-[#342F28] overflow-hidden">
                        <div
                          className="h-full bg-[#C48332]"
                          style={{ width: `${entry.progressPercent}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenBook(entry)}
                          className="text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] hover:underline cursor-pointer"
                        >
                          {entry.progressPercent > 0 ? 'Continue' : 'Read Now'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBook(entry.bookId)}
                          aria-label={`Remove ${entry.title}`}
                          className="p-1 text-[#6E675F] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : tab === 'notes' ? (
        <div className="space-y-3">
          {notes.length === 0 ? (
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-12 text-center space-y-2">
              <NotebookPen className="w-9 h-9 text-[#C48332] mx-auto" />
              <h2 className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                No reading notes yet
              </h2>
              <p className="text-sm text-[#6E675F] dark:text-[#A79E93]">
                While reading any book, highlight sentences or tap Add Note to build your personal study notebook.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {notes.map((note) => (
                <div
                  key={note.id}
                  className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0" dir="auto">
                      <p className="font-display font-semibold text-sm text-[#1E1B18] dark:text-[#FAF8F4] truncate">
                        {note.bookTitle}
                      </p>
                      <p className="text-xs text-[#A86D24] dark:text-[#E2A856]">
                        Chapter {note.chapterIndex + 1} · {note.chapterTitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteNote(note.id)}
                      aria-label="Delete note"
                      className="p-1.5 text-[#6E675F] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p dir="auto" className="text-xs italic text-[#4A453F] dark:text-[#CFC7BD] bg-[#FAF8F4] dark:bg-[#181614] p-3 rounded-xl">
                    “{note.selectedText}”
                  </p>
                  {note.noteText && (
                    <p dir="auto" className="text-sm text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed">
                      {note.noteText}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <VocabularyView
          words={vocabulary}
          onToggleMastered={onToggleMastered}
          onDeleteWord={onDeleteWord}
          onBrowseBooks={onBrowseBooks}
        />
      )}
    </div>
  );
}
