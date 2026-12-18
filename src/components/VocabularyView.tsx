import { useState } from 'react';
import { BookMarked, CheckCircle2, Search, Trash2, Volume2 } from 'lucide-react';
import type { VocabularyWord } from '../types/book';

interface VocabularyViewProps {
  words: VocabularyWord[];
  onToggleMastered: (id: string) => void;
  onDeleteWord: (id: string) => void;
  onBrowseBooks: () => void;
}

export function VocabularyView({
  words,
  onToggleMastered,
  onDeleteWord,
  onBrowseBooks,
}: VocabularyViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'learning' | 'mastered'>('all');

  const speakWord = (word: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(word);
      u.lang = 'en-US';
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

  return (
    <div className="space-y-8 pb-12">
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
            My English Vocabulary Bank
          </h1>
          <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 tabular-nums">
            {words.length} saved words · {masteredCount} mastered
          </p>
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
      </section>

      {words.length > 0 && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#6E675F] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter saved words..."
            className="w-full h-11 pl-11 pr-4 rounded-xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] text-sm focus:outline-none focus:ring-2 focus:ring-[#C48332]"
          />
        </div>
      )}

      {words.length === 0 ? (
        <div className="bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-3xl p-12 text-center space-y-4">
          <BookMarked className="w-10 h-10 text-[#C48332] mx-auto" />
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Build your English vocabulary while reading
            </h2>
            <p className="text-sm text-[#6E675F] dark:text-[#A79E93] mt-1 max-w-md mx-auto">
              Whenever you tap an unfamiliar English word in a book, click “Save Word to Vocabulary” to review it here anytime.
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
      ) : (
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

                <p className="text-sm text-[#1E1B18] dark:text-[#FAF8F4] leading-relaxed">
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
      )}
    </div>
  );
}
