export interface BookAuthor {
  name: string;
  birthYear: number | null;
  deathYear: number | null;
}

export type BookEra = 'modern' | 'classic' | 'ancient';

export interface BookSummary {
  id: string;
  title: string;
  authors: BookAuthor[];
  subjects: string[];
  bookshelves: string[];
  category: string;
  era?: BookEra;
  level?: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  isNovel?: boolean;
  downloadCount: number;
  coverUrl: string;
  languages: string[];
  synopsis?: string;
  estimatedPages: number;
}

export interface BookChapter {
  index: number;
  title: string;
  paragraphs: string[];
  wordCount: number;
  readMinutes: number;
}

export interface BookTextData {
  bookId: string;
  title: string;
  totalWords: number;
  estimatedPages: number;
  chapters: BookChapter[];
}

export interface WordDefinitionMeaning {
  partOfSpeech: string;
  definitions: {
    definition: string;
    example?: string;
    synonyms: string[];
  }[];
  synonyms: string[];
}

export interface WordDefinition {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: WordDefinitionMeaning[];
  source: 'dictionaryapi' | 'datamuse';
}

export type HighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface LibraryEntry {
  ownerId: string;
  bookId: string;
  title: string;
  author: string;
  coverUrl?: string;
  status: 'reading' | 'saved' | 'finished';
  currentChapterIndex: number;
  totalChapters: number;
  progressPercent: number;
  scrollOffset?: number;
  updatedAt?: string;
}

export interface ReadingNote {
  id: string;
  ownerId: string;
  bookId: string;
  bookTitle: string;
  chapterIndex: number;
  chapterTitle: string;
  paragraphIndex: number;
  selectedText: string;
  noteText?: string;
  color: HighlightColor;
  updatedAt?: string;
}

export interface VocabularyWord {
  id: string;
  ownerId: string;
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition: string;
  example?: string;
  bookId?: string;
  bookTitle?: string;
  mastered: boolean;
  updatedAt?: string;
}

export interface BookReview {
  id: string;
  userId: string;
  bookId: string;
  authorName: string;
  rating: number;
  comment: string;
  updatedAt?: string;
}

export type ReaderTheme = 'light' | 'sepia' | 'sage' | 'dark' | 'oled';
export type ReaderFont = 'lora' | 'fraunces' | 'merriweather' | 'garamond' | 'sans';
export type ReaderPageWidth = 'narrow' | 'classic' | 'wide';
export type ReaderTextAlign = 'left' | 'justify';
export type ReaderReadingMode = 'paged' | 'scroll';
export type ReaderSidePadding = 'compact' | 'normal' | 'generous';
export type TranslationLanguage = 'ar' | 'darija' | 'fr' | 'es' | 'en';

export interface TranslationResult {
  sourceText: string;
  targetLang: TranslationLanguage;
  translatedText: string;
  explanation?: string;
}

