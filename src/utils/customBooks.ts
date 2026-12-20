import type { BookChapter, BookSummary, BookTextData } from '../types/book';

const CUSTOM_TEXT_PREFIX = 'rbooks_custom_book_text_v1_';
const MAX_LOCAL_BOOK_CHARS = 2_200_000;

export function isLocalBookId(bookId: string): boolean {
  return bookId.startsWith('local_');
}

function splitIntoParagraphs(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((block) => block.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((block) => block.length > 0);

  if (blocks.length > 1) return blocks;

  // Fallback for single-newline formatted texts
  return normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const CHAPTER_HEADING_RE =
  /^(?:chapter\s+(?:\d+|[ivxlcdm]+)\b.*|part\s+(?:\d+|[ivxlcdm]+)\b.*|book\s+(?:\d+|[ivxlcdm]+)\b.*|الفصل\s+.*|الباب\s+.*|الجزء\s+.*)$/i;

function buildChaptersFromText(rawText: string, bookTitle: string, isArabic: boolean): BookChapter[] {
  const paragraphs = splitIntoParagraphs(rawText);
  if (paragraphs.length === 0) return [];

  const headingIndices: number[] = [];
  for (let i = 0; i < paragraphs.length; i += 1) {
    const p = paragraphs[i];
    if (p.length <= 90 && CHAPTER_HEADING_RE.test(p)) {
      headingIndices.push(i);
    }
  }

  // If the text has explicit chapter headings, split by them
  if (headingIndices.length >= 2 || (headingIndices.length === 1 && headingIndices[0] > 0)) {
    const chapters: BookChapter[] = [];
    const firstHeading = headingIndices[0];
    if (firstHeading > 0) {
      const introParas = paragraphs.slice(0, firstHeading);
      if (introParas.length > 0) {
        const wc = introParas.join(' ').split(/\s+/).filter(Boolean).length;
        chapters.push({
          index: chapters.length,
          title: isArabic ? 'مقدمة' : 'Opening',
          paragraphs: introParas,
          wordCount: wc,
          readMinutes: Math.max(1, Math.round(wc / 200)),
        });
      }
    }

    for (let h = 0; h < headingIndices.length; h += 1) {
      const start = headingIndices[h];
      const end = h + 1 < headingIndices.length ? headingIndices[h + 1] : paragraphs.length;
      const title = paragraphs[start];
      const bodyParas = paragraphs.slice(start + 1, end);
      if (bodyParas.length > 0) {
        const wc = bodyParas.join(' ').split(/\s+/).filter(Boolean).length;
        chapters.push({
          index: chapters.length,
          title,
          paragraphs: bodyParas,
          wordCount: wc,
          readMinutes: Math.max(1, Math.round(wc / 200)),
        });
      }
    }
    if (chapters.length > 0) return chapters;
  }

  // Otherwise group into comfortable readable chapters (~1,200 words or 14 paragraphs max)
  const chapters: BookChapter[] = [];
  let buffer: string[] = [];
  let bufferWords = 0;

  const flush = () => {
    if (buffer.length === 0) return;
    const num = chapters.length + 1;
    chapters.push({
      index: chapters.length,
      title: isArabic ? `القسم ${num}` : `Part ${num}`,
      paragraphs: buffer,
      wordCount: bufferWords,
      readMinutes: Math.max(1, Math.round(bufferWords / 200)),
    });
    buffer = [];
    bufferWords = 0;
  };

  for (const para of paragraphs) {
    const wc = para.split(/\s+/).filter(Boolean).length;
    if (buffer.length > 0 && (bufferWords + wc > 1200 || buffer.length >= 14)) {
      flush();
    }
    buffer.push(para);
    bufferWords += wc;
  }
  flush();

  if (chapters.length === 1) {
    chapters[0].title = bookTitle;
  }

  return chapters;
}

export interface CreateCustomBookInput {
  title: string;
  author?: string;
  language: 'en' | 'ar';
  rawText: string;
}

export function saveCustomBook(input: CreateCustomBookInput): {
  book: BookSummary;
  totalChapters: number;
} {
  const title = input.title.trim();
  const author = (input.author || '').trim() || (input.language === 'ar' ? 'كتابي الخاص' : 'My Imported Book');
  const rawText = input.rawText.trim();

  if (!title) {
    throw new Error('Please enter a book title.');
  }
  if (!rawText) {
    throw new Error('Please paste text or upload a .txt file.');
  }
  if (rawText.length > MAX_LOCAL_BOOK_CHARS) {
    throw new Error('This file is too large for browser storage (max ~2 MB). Try splitting it into smaller parts.');
  }

  const isArabic = input.language === 'ar';
  const chapters = buildChaptersFromText(rawText, title, isArabic);
  if (chapters.length === 0) {
    throw new Error('Could not find readable paragraphs in this text.');
  }

  const totalWords = chapters.reduce((acc, ch) => acc + ch.wordCount, 0);
  const bookId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const estimatedPages = Math.max(1, Math.round(totalWords / 250));

  const payload: BookTextData = {
    bookId,
    title,
    totalWords,
    estimatedPages,
    chapters,
  };

  try {
    localStorage.setItem(`${CUSTOM_TEXT_PREFIX}${bookId}`, JSON.stringify(payload));
  } catch {
    throw new Error('Browser storage is full. Remove an older imported book or use a smaller text file.');
  }

  const book: BookSummary = {
    id: bookId,
    title,
    authors: [{ name: author, birthYear: null, deathYear: null }],
    subjects: ['Imported', 'Personal Library'],
    bookshelves: ['My Imports'],
    category: 'Personal',
    downloadCount: 0,
    coverUrl: '',
    languages: [input.language],
    estimatedPages: Math.max(1, Math.round(totalWords / 250)),
    synopsis: isArabic
      ? 'كتاب مستورد محفوظ محلياً على جهازك للقراءة مع الترجمة والملاحظات.'
      : 'Imported onto your device for comfortable reading with instant translation, highlights, and notes.',
  };

  return { book, totalChapters: chapters.length };
}

export function loadCustomBookText(bookId: string): BookTextData | null {
  try {
    const raw = localStorage.getItem(`${CUSTOM_TEXT_PREFIX}${bookId}`);
    if (!raw) return null;
    return JSON.parse(raw) as BookTextData;
  } catch {
    return null;
  }
}

export function deleteCustomBook(bookId: string): void {
  if (!isLocalBookId(bookId)) return;
  try {
    localStorage.removeItem(`${CUSTOM_TEXT_PREFIX}${bookId}`);
  } catch {
    // Ignore storage removal errors
  }
}
