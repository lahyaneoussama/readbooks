import { useRef, useState } from 'react';
import { BookMarked, BookOpen, Bookmark, FileText, Loader2, NotebookPen, Plus, Trash2, Upload, X } from 'lucide-react';
import type { BookSummary, LibraryEntry, ReadingNote, VocabularyWord } from '../types/book';
import { isLocalBookId, saveCustomBook } from '../utils/customBooks';
import { extractBookFile } from '../utils/importFiles';
import { BookCover } from './BookCover';
import { VocabularyView } from './VocabularyView';

interface LibraryViewProps {
  library: LibraryEntry[];
  notes: ReadingNote[];
  vocabulary: VocabularyWord[];
  onOpenBook: (entry: LibraryEntry) => void;
  onImportBook: (book: BookSummary, totalChapters: number) => void;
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
  onImportBook,
  onRemoveBook,
  onDeleteNote,
  onToggleMastered,
  onDeleteWord,
  onBrowseBooks,
}: LibraryViewProps) {
  const [tab, setTab] = useState<'books' | 'notes' | 'vocabulary'>('books');
  const [filter, setFilter] = useState<'all' | 'reading' | 'saved' | 'finished'>('all');

  // Import My Book Modal State
  const [showImport, setShowImport] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importAuthor, setImportAuthor] = useState('');
  const [importLang, setImportLang] = useState<'en' | 'ar'>('en');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [extractingLabel, setExtractingLabel] = useState<string | null>(null);
  const [extractSummary, setExtractSummary] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredBooks = library.filter((item) => (filter === 'all' ? true : item.status === filter));

  const resetImportModal = () => {
    setImportTitle('');
    setImportAuthor('');
    setImportLang('en');
    setImportText('');
    setImportError(null);
    setSelectedFileName(null);
    setExtractingLabel(null);
    setExtractSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    setExtractSummary(null);
    setSelectedFileName(file.name);
    setExtractingLabel('Reading file...');

    try {
      const extracted = await extractBookFile(file, (label) => setExtractingLabel(label));
      setImportText(extracted.text);
      if (extracted.title && !importTitle.trim()) {
        setImportTitle(extracted.title);
      }
      if (extracted.author && !importAuthor.trim()) {
        setImportAuthor(extracted.author);
      }
      if (extracted.language) {
        setImportLang(extracted.language);
      }
      setExtractSummary(extracted.detailLabel);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Could not read that file. Try another PDF, EPUB, or .txt file.'
      );
      setSelectedFileName(null);
    } finally {
      setExtractingLabel(null);
    }
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    try {
      const { book, totalChapters } = saveCustomBook({
        title: importTitle,
        author: importAuthor,
        language: importLang,
        rawText: importText,
      });
      setShowImport(false);
      resetImportModal();
      onImportBook(book, totalChapters);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to import this book.');
    }
  };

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

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => {
              resetImportModal();
              setShowImport(true);
            }}
            className="min-h-[42px] sm:min-h-[40px] w-full sm:w-auto px-4 py-2 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Import PDF / EPUB / TXT</span>
          </button>

          <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-xl w-full sm:w-fit">
            <button
              type="button"
              onClick={() => setTab('books')}
              className={`min-h-[38px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'books'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>Books ({library.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`min-h-[38px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'notes'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
              }`}
            >
              <NotebookPen className="w-3.5 h-3.5 shrink-0" />
              <span>Notes ({notes.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('vocabulary')}
              className={`min-h-[38px] px-2 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'vocabulary'
                  ? 'bg-[#C48332] text-white'
                  : 'text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18]'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5 shrink-0" />
              <span>Words ({vocabulary.length})</span>
            </button>
          </div>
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
            <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-10 sm:p-12 text-center space-y-4">
              <BookOpen className="w-10 h-10 text-[#C48332] mx-auto" />
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Your shelf is ready for its first book
                </h2>
                <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 max-w-md mx-auto">
                  Bookmark any English or Arabic book, or import your own PDF, EPUB, or .txt file to read with Darija translation, Read-Along voice, and notes.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    resetImportModal();
                    setShowImport(true);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#1E1B18] dark:bg-[#FAF8F4] text-white dark:text-[#1E1B18] text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Upload className="w-4 h-4" />
                  <span>Import PDF / EPUB / TXT</span>
                </button>
                <button
                  type="button"
                  onClick={onBrowseBooks}
                  className="px-6 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-sm font-semibold cursor-pointer"
                >
                  Browse Free Books
                </button>
              </div>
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
                      coverUrl={entry.coverUrl}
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
                        {isLocalBookId(entry.bookId) && (
                          <span className="ml-1.5 text-[11px] font-semibold text-[#A86D24] dark:text-[#E2A856]">
                            · On Device
                          </span>
                        )}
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

      {/* Import My Book Modal */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import your own book"
        >
          <div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#221F1B] border-t sm:border border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Import My Book
                </h2>
                <p className="text-xs sm:text-sm text-[#6E675F] dark:text-[#A79E93] mt-0.5">
                  Upload a PDF, EPUB, or .txt file (or paste text) to read with fast Darija translation, Read-Along voice, highlights, and notes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImport(false)}
                aria-label="Close import dialog"
                className="p-1.5 text-[#6E675F] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              {/* File picker */}
              <div className="space-y-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.pdf,.epub,text/plain,application/pdf,application/epub+zip"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={Boolean(extractingLabel)}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-4 rounded-2xl border border-dashed border-[#C48332]/60 bg-[#FDF8EF] dark:bg-[#2B241A] hover:bg-[#FAF1E0] dark:hover:bg-[#352C1F] transition-colors flex flex-col items-center justify-center gap-1 text-sm font-semibold text-[#A86D24] dark:text-[#E2A856] cursor-pointer disabled:opacity-75"
                >
                  {extractingLabel ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span>{extractingLabel}</span>
                    </div>
                  ) : selectedFileName ? (
                    <>
                      <div className="flex items-center gap-2 max-w-full">
                        <FileText className="w-4 h-4 shrink-0" />
                        <span className="truncate">{selectedFileName}</span>
                      </div>
                      {extractSummary && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          {extractSummary}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <Upload className="w-4 h-4 shrink-0" />
                        <span>Choose PDF, EPUB, or .txt File</span>
                      </div>
                      <span className="text-[11px] font-normal text-[#8A7D6B] dark:text-[#B8AB98]">
                        Text-based PDF &amp; EPUB up to 25 MB · Parsed privately on your device
                      </span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                    Book Title
                  </span>
                  <input
                    type="text"
                    required
                    value={importTitle}
                    onChange={(e) => setImportTitle(e.target.value)}
                    placeholder="e.g. Atomic Habits Notes"
                    className="w-full h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] placeholder:text-[#8E867D] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                    Author (Optional)
                  </span>
                  <input
                    type="text"
                    value={importAuthor}
                    onChange={(e) => setImportAuthor(e.target.value)}
                    placeholder="e.g. Author name"
                    className="w-full h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] placeholder:text-[#8E867D] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Language
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setImportLang('en')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      importLang === 'en'
                        ? 'bg-[#C48332] border-[#C48332] text-white'
                        : 'bg-[#FAF8F4] dark:bg-[#181614] border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F] dark:text-[#A79E93]'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportLang('ar')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                      importLang === 'ar'
                        ? 'bg-[#C48332] border-[#C48332] text-white'
                        : 'bg-[#FAF8F4] dark:bg-[#181614] border-[#E6E0D4] dark:border-[#342F28] text-[#6E675F] dark:text-[#A79E93]'
                    }`}
                  >
                    العربية
                  </button>
                </div>
              </div>

              <label className="space-y-1 block">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                    Book Text or Chapter
                  </span>
                  {importText.trim().length > 0 && (
                    <span className="text-[11px] text-[#6E675F] dark:text-[#A79E93] tabular-nums">
                      {importText.trim().split(/\s+/).length.toLocaleString()} words
                    </span>
                  )}
                </div>
                <textarea
                  dir="auto"
                  rows={7}
                  required
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste your text here, or upload a .txt file above..."
                  className="w-full p-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-sm text-[#1E1B18] dark:text-[#FAF8F4] placeholder:text-[#8E867D] focus:outline-none focus:ring-2 focus:ring-[#C48332] resize-y"
                />
              </label>

              {importError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {importError}
                </p>
              )}

              <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                Saved privately on this device only. Works offline inside the reader.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowImport(false)}
                  className="h-10 px-4 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] text-xs font-semibold text-[#6E675F] dark:text-[#A79E93] hover:text-[#1E1B18] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={Boolean(extractingLabel)}
                  className="h-10 px-5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Save &amp; Start Reading
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
