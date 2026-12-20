import type { TranslationLanguage, TranslationResult } from '../types/book';

const STORAGE_KEY = 'rbooks_trans_cache_v1';
const MAX_ENTRIES = 350;

const memCache = new Map<string, TranslationResult>();
const inflight = new Map<string, Promise<TranslationResult>>();
let hydrated = false;

function hydrate() {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const entries = JSON.parse(raw) as [string, TranslationResult][];
    if (Array.isArray(entries)) {
      for (const [k, v] of entries.slice(-MAX_ENTRIES)) {
        if (k && v?.translatedText) memCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function persist() {
  try {
    const entries = Array.from(memCache.entries()).slice(-MAX_ENTRIES);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

export function makeTranslationKey(text: string, targetLang: TranslationLanguage): string {
  return `${targetLang}|${text.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 260)}`;
}

export function getCachedTranslation(
  text: string,
  targetLang: TranslationLanguage
): TranslationResult | null {
  hydrate();
  const key = makeTranslationKey(text, targetLang);
  const hit = memCache.get(key);
  if (!hit) return null;
  // Touch entry for LRU behavior
  memCache.delete(key);
  memCache.set(key, hit);
  return hit;
}

export function setCachedTranslation(
  text: string,
  targetLang: TranslationLanguage,
  result: TranslationResult
): void {
  hydrate();
  const key = makeTranslationKey(text, targetLang);
  if (memCache.size >= MAX_ENTRIES) {
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
  memCache.set(key, result);
  persist();
}

export async function fetchTranslationFast(params: {
  text: string;
  targetLang: TranslationLanguage;
  context?: string;
  signal?: AbortSignal;
}): Promise<TranslationResult> {
  const clean = params.text.trim();
  const hit = getCachedTranslation(clean, params.targetLang);
  if (hit) return hit;

  const key = makeTranslationKey(clean, params.targetLang);
  const existingPromise = inflight.get(key);
  if (existingPromise && !params.signal) {
    return existingPromise;
  }

  const reqPromise = (async () => {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        text: clean,
        targetLang: params.targetLang,
        // Skip sending giant context paragraphs for simple single-word taps so payloads stay tiny and cache hits are instant
        context: clean.includes(' ') ? (params.context || '').slice(0, 220) : '',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.translatedText) {
      throw new Error(data?.error || 'Could not translate this text.');
    }
    const result = data as TranslationResult;
    setCachedTranslation(clean, params.targetLang, result);
    return result;
  })();

  if (!params.signal) {
    inflight.set(key, reqPromise);
    reqPromise.finally(() => {
      inflight.delete(key);
    });
  }

  return reqPromise;
}
