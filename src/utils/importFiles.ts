export interface ExtractedBookFile {
  text: string;
  title?: string;
  author?: string;
  language?: 'en' | 'ar';
  detailLabel: string;
}

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;

function detectLanguage(sample: string): 'en' | 'ar' {
  const matches = sample.slice(0, 2000).match(/[\u0600-\u06FF]/g);
  return matches && matches.length > 25 ? 'ar' : 'en';
}

function cleanFileNameToTitle(fileName: string): string {
  return fileName
    .replace(/\.(txt|md|pdf|epub)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function joinBrokenLines(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Rejoin hyphenated line breaks: "under-\nstand" -> "understand"
    .replace(/(\p{L})-\n(\p{L})/gu, '$1$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractTextFromPdf(
  file: File,
  onProgress?: (label: string) => void
): Promise<ExtractedBookFile> {
  onProgress?.('Opening PDF...');
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  let title: string | undefined;
  let author: string | undefined;
  try {
    const meta = await pdf.getMetadata();
    const info = meta.info as Record<string, unknown> | undefined;
    if (info && typeof info.Title === 'string' && info.Title.trim().length > 1) {
      title = info.Title.trim();
    }
    if (info && typeof info.Author === 'string' && info.Author.trim().length > 1) {
      author = info.Author.trim();
    }
  } catch {
    // Metadata is optional
  }

  const pageBlocks: string[] = [];
  const totalPages = pdf.numPages;

  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    if (pageNum === 1 || pageNum === totalPages || pageNum % 2 === 0) {
      onProgress?.(`Reading PDF page ${pageNum} of ${totalPages}...`);
    }

    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();

    // Group positioned text items into lines using Y coordinate
    type LineEntry = { y: number; items: { x: number; str: string; height: number }[] };
    const lines: LineEntry[] = [];

    for (const rawItem of content.items) {
      if (!('str' in rawItem) || !rawItem.str) continue;
      const str = rawItem.str;
      if (!str.trim()) continue;
      const x = Array.isArray(rawItem.transform) ? Number(rawItem.transform[4]) || 0 : 0;
      const y = Array.isArray(rawItem.transform) ? Number(rawItem.transform[5]) || 0 : 0;
      const height = Math.abs(Number(rawItem.height) || (Array.isArray(rawItem.transform) ? Number(rawItem.transform[3]) : 12) || 12);

      // Find an existing line with a close Y position
      const tolerance = Math.max(3, height * 0.45);
      let matched = lines.find((line) => Math.abs(line.y - y) <= tolerance);
      if (!matched) {
        matched = { y, items: [] };
        lines.push(matched);
      }
      matched.items.push({ x, str, height });
    }

    // Sort lines top-to-bottom
    lines.sort((a, b) => b.y - a.y);

    // Estimate median line gap to detect paragraph breaks cleanly
    const gaps: number[] = [];
    for (let i = 1; i < lines.length; i += 1) {
      const gap = lines[i - 1].y - lines[i].y;
      if (gap > 2 && gap < 80) gaps.push(gap);
    }
    gaps.sort((a, b) => a - b);
    const medianGap = gaps.length > 0 ? gaps[Math.floor(gaps.length / 2)] : 14;
    const paragraphGapThreshold = medianGap * 1.45;

    const paragraphs: string[] = [];
    let currentPara: string[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      // For RTL Arabic lines keep descending X if predominant Arabic, otherwise ascending X
      const joinedSample = line.items.map((it) => it.str).join('');
      const isRtlLine = ARABIC_CHAR_RE.test(joinedSample);
      line.items.sort((a, b) => (isRtlLine ? b.x - a.x : a.x - b.x));

      const lineText = line.items
        .map((it) => it.str.trim())
        .filter(Boolean)
        .join(' ')
        .replace(/\s+([,.;:!?])/g, '$1')
        .trim();

      if (!lineText) continue;
      // Skip lonely page numbers
      if (/^\d{1,4}$/.test(lineText) && (i === 0 || i === lines.length - 1)) continue;

      if (i > 0) {
        const gap = lines[i - 1].y - line.y;
        const prevLine = currentPara[currentPara.length - 1] || '';
        const endsWithSentence = /[.!?؟:»"”]$/.test(prevLine);
        if (gap > paragraphGapThreshold || (gap > medianGap * 1.15 && endsWithSentence && prevLine.length > 35)) {
          if (currentPara.length > 0) {
            paragraphs.push(currentPara.join(' '));
            currentPara = [];
          }
        }
      }

      // If previous word ended with hyphen in Latin text, glue it back smoothly
      if (currentPara.length > 0 && !isRtlLine && /\p{L}-$/u.test(currentPara[currentPara.length - 1])) {
        const prev = currentPara.pop()!.slice(0, -1);
        currentPara.push(`${prev}${lineText}`);
      } else {
        currentPara.push(lineText);
      }
    }

    if (currentPara.length > 0) {
      paragraphs.push(currentPara.join(' '));
    }

    if (paragraphs.length > 0) {
      pageBlocks.push(paragraphs.join('\n\n'));
    }
  }

  const fullText = joinBrokenLines(pageBlocks.join('\n\n'));
  if (!fullText || fullText.length < 20) {
    throw new Error(
      'This PDF appears to be scanned images without selectable text. Try a text-based PDF, EPUB, or .txt file.'
    );
  }

  return {
    text: fullText,
    title: title || cleanFileNameToTitle(file.name),
    author,
    language: detectLanguage(fullText),
    detailLabel: `${totalPages} ${totalPages === 1 ? 'page' : 'pages'} extracted from PDF`,
  };
}

function resolveRelativePath(basePath: string, href: string): string {
  const cleanHref = href.split('#')[0].split('?')[0];
  const baseParts = basePath.split('/');
  baseParts.pop(); // remove filename
  for (const seg of cleanHref.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') baseParts.pop();
    else baseParts.push(seg);
  }
  return baseParts.join('/');
}

function extractReadableTextFromHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  // Remove scripts, styles, nav boilerplate
  doc.querySelectorAll('script, style, nav, svg, noscript').forEach((el) => el.remove());

  const blocks: string[] = [];
  const blockNodes = doc.body.querySelectorAll('h1, h2, h3, h4, h5, h6, p, blockquote, li');

  if (blockNodes.length > 0) {
    blockNodes.forEach((node) => {
      // Avoid duplicating nested paragraphs inside blockquotes/list items
      if (node.tagName === 'BLOCKQUOTE' && node.querySelector('p')) return;
      if (node.tagName === 'LI' && node.querySelector('p')) return;
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length > 0) {
        blocks.push(text);
      }
    });
  } else {
    const fallback = (doc.body.textContent || '').replace(/\r\n/g, '\n');
    fallback
      .split(/\n{2,}/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .forEach((s) => blocks.push(s));
  }

  return blocks.join('\n\n');
}

async function extractTextFromEpub(
  file: File,
  onProgress?: (label: string) => void
): Promise<ExtractedBookFile> {
  onProgress?.('Opening EPUB book...');
  const JSZip = (await import('jszip')).default;
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('This EPUB file is missing its package manifest (container.xml).');
  }

  const containerXml = await containerFile.async('string');
  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfileEl = containerDoc.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Could not locate the content file inside this EPUB.');
  }

  const opfEntry = zip.file(opfPath);
  if (!opfEntry) {
    throw new Error('Could not read the EPUB content manifest.');
  }

  const opfXml = await opfEntry.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const rawTitle = opfDoc.querySelector('title, dc\\:title')?.textContent?.trim();
  const rawAuthor = opfDoc.querySelector('creator, dc\\:creator')?.textContent?.trim();
  const rawLang = opfDoc.querySelector('language, dc\\:language')?.textContent?.trim().toLowerCase();

  // Build manifest id -> full zip path map
  const manifest = new Map<string, { path: string; mediaType: string }>();
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    const mediaType = item.getAttribute('media-type') || '';
    if (id && href) {
      manifest.set(id, {
        path: resolveRelativePath(opfPath, decodeURIComponent(href)),
        mediaType,
      });
    }
  });

  // Read spine order
  const chapterPaths: string[] = [];
  opfDoc.querySelectorAll('spine > itemref').forEach((itemRef) => {
    const idref = itemRef.getAttribute('idref');
    if (!idref) return;
    const entry = manifest.get(idref);
    if (!entry) return;
    if (
      entry.mediaType.includes('html') ||
      entry.mediaType.includes('xml') ||
      /\.(xhtml|html|htm)$/i.test(entry.path)
    ) {
      chapterPaths.push(entry.path);
    }
  });

  if (chapterPaths.length === 0) {
    throw new Error('No readable chapters were found inside this EPUB.');
  }

  const sections: string[] = [];
  for (let i = 0; i < chapterPaths.length; i += 1) {
    if (i === 0 || i === chapterPaths.length - 1 || i % 2 === 0) {
      onProgress?.(`Extracting chapter ${i + 1} of ${chapterPaths.length}...`);
    }
    const zipItem = zip.file(chapterPaths[i]);
    if (!zipItem) continue;
    const html = await zipItem.async('string');
    const sectionText = extractReadableTextFromHtml(html);
    if (sectionText.trim().length > 0) {
      sections.push(sectionText);
    }
  }

  const fullText = joinBrokenLines(sections.join('\n\n'));
  if (!fullText || fullText.length < 20) {
    throw new Error('Could not extract readable text from this EPUB file.');
  }

  const detectedLang: 'en' | 'ar' =
    rawLang && rawLang.startsWith('ar') ? 'ar' : detectLanguage(fullText);

  return {
    text: fullText,
    title: rawTitle || cleanFileNameToTitle(file.name),
    author: rawAuthor || undefined,
    language: detectedLang,
    detailLabel: `${sections.length} ${sections.length === 1 ? 'section' : 'sections'} extracted from EPUB`,
  };
}

export async function extractBookFile(
  file: File,
  onProgress?: (label: string) => void
): Promise<ExtractedBookFile> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('PDF file is too large (max 25 MB).');
    }
    return extractTextFromPdf(file, onProgress);
  }

  if (lowerName.endsWith('.epub') || file.type === 'application/epub+zip') {
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('EPUB file is too large (max 25 MB).');
    }
    return extractTextFromEpub(file, onProgress);
  }

  // Plain text / Markdown fallback
  if (file.size > 2_500_000) {
    throw new Error('Text file is too large (max 2.5 MB). Try splitting it into smaller parts.');
  }
  const content = await file.text();
  const cleaned = joinBrokenLines(content);
  return {
    text: cleaned,
    title: cleanFileNameToTitle(file.name),
    language: detectLanguage(cleaned),
    detailLabel: 'Text file loaded',
  };
}
