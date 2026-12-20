export type FormattedBlockKind = 'prose' | 'dialogue' | 'heading' | 'divider';

export interface FormattedParagraph {
  originalIndex: number;
  text: string;
  kind: FormattedBlockKind;
}

const DIVIDER_RE = /^(?:[\*\-—_~=✦•·]{3,}|(?:\*\s+){2,}\*|(?:-\s+){2,}-)$/;
const NOISE_LINE_RE =
  /^(?:\[[^\]]*(?:illustration|image|figure|page|pg\.?|footnote|note|transcriber|gutenberg)[^\]]*\]|page\s+\d+|\d{1,4}|-\s*\d+\s*-|by|contents|table of contents|end of chapter.*|transcriber['’]s note.*)$/i;
const BARE_ROMAN_RE = /^[IVXLCDM]+\.?$/;
const SUBHEADING_RE =
  /^(?:chapter|part|book|section|act|scene|volume|prologue|epilogue|preface|introduction|appendix|الفصل|الباب|الجزء|القسم|المقدمة|الخاتمة)\b/i;

export function cleanChapterTitle(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[←→]/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/_/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\.+$/, '')
    .trim();

  if (!cleaned) return rawTitle.trim();

  // Soften shouting ALL-CAPS English chapter titles like "THE MURDER OF ROGER ACKROYD"
  if (/^[A-Z0-9\s.,'’\-:;!?&]+$/.test(cleaned) && cleaned.length > 4) {
    const smallWords = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'via', 'with']);
    return cleaned
      .toLowerCase()
      .split(' ')
      .map((word, idx) => {
        if (!word) return word;
        if (/^(?:[ivxlcdm]+\.?)$/i.test(word)) return word.toUpperCase();
        if (idx > 0 && smallWords.has(word)) return word;
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }

  return cleaned;
}

export function cleanBookParagraph(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\[(?:Illustration|Image|Figure|Pg\.?\s*\d+|Page\s*\d+|Footnote\s*\d*|Transcriber[^\]]*)[^\]]*\]/gi, '')
    .replace(/\[\d{1,3}\]/g, '')
    .replace(/[←→]/g, '')
    .replace(/(^|\s)_([^_\n]+)_(\s|$|[.,!?;:'"’”)])/g, '$1$2$3')
    .replace(/(^|\s)\*([^*\n]+)\*(\s|$|[.,!?;:'"’”)])/g, '$1$2$3')
    .replace(/_{2,}/g, '—')
    .replace(/_/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

export function classifyParagraph(text: string): FormattedBlockKind {
  if (DIVIDER_RE.test(text)) return 'divider';

  if (
    text.length <= 68 &&
    !/[.!?؟]$/.test(text) &&
    (SUBHEADING_RE.test(text) ||
      (/^[A-Z0-9\s.,'’\-:&]+$/.test(text) && text.length >= 3 && /[A-Z]{2,}/.test(text)))
  ) {
    return 'heading';
  }

  if (/^["“'‘—–«]/.test(text)) {
    return 'dialogue';
  }

  return 'prose';
}

export function formatChapterParagraphs(
  paragraphs: string[],
  chapterTitle: string
): FormattedParagraph[] {
  const normTitle = cleanChapterTitle(chapterTitle).toLowerCase();
  const out: FormattedParagraph[] = [];

  for (let i = 0; i < paragraphs.length; i += 1) {
    const text = cleanBookParagraph(paragraphs[i]);
    if (!text) continue;

    // Drop stray boilerplate noise lines in the first few slots or standalone numbers
    if (NOISE_LINE_RE.test(text) && text.length <= 60) continue;
    if (BARE_ROMAN_RE.test(text)) continue;

    // Drop Wikisource author header lines right at the start of Arabic chapters
    if (i <= 2 && /المؤلف/.test(text) && text.length < 140) continue;

    // Avoid duplicating the chapter title right underneath itself
    if (i <= 3 && text.length <= 90) {
      const normP = cleanChapterTitle(text).toLowerCase();
      if (normP === normTitle || normP === `${normTitle}.`) continue;
    }

    const kind = classifyParagraph(text);

    // Avoid consecutive dividers
    if (kind === 'divider' && out[out.length - 1]?.kind === 'divider') {
      continue;
    }

    out.push({
      originalIndex: i,
      text,
      kind,
    });
  }

  // Fallback: never return an empty array if raw chapter had text
  if (out.length === 0) {
    return paragraphs
      .map((raw, i) => ({
        originalIndex: i,
        text: cleanBookParagraph(raw),
        kind: 'prose' as const,
      }))
      .filter((item) => item.text.length > 0);
  }

  return out;
}
