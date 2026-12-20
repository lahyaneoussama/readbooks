export type VoiceLang = 'en' | 'ar';

const PREFERRED_ENGLISH_PATTERNS = [
  /google us english/i,
  /google uk english female/i,
  /google uk english male/i,
  /aria.*natural/i,
  /jenny.*natural/i,
  /guy.*natural/i,
  /libby.*natural/i,
  /sonia.*natural/i,
  /ryan.*natural/i,
  /samantha/i,
  /daniel/i,
  /karen/i,
  /moira/i,
  /tessa/i,
  /ava.*enhanced/i,
  /allison/i,
  /natural/i,
  /enhanced/i,
];

const PREFERRED_ARABIC_PATTERNS = [
  /google.*العربية/i,
  /google.*arabic/i,
  /hamed.*natural/i,
  /zariyah.*natural/i,
  /salma.*natural/i,
  /shakir.*natural/i,
  /mouna.*natural/i,
  /jamal.*natural/i,
  /amal.*natural/i,
  /rana.*natural/i,
  /taim.*natural/i,
  /sana.*natural/i,
  /lina.*natural/i,
  /bassel.*natural/i,
  /fatima.*natural/i,
  /hamdan.*natural/i,
  /maged/i,
  /majed/i,
  /tarik/i,
  /laila/i,
  /mariam/i,
  /zeina/i,
  /hoda/i,
  /naayf/i,
  /natural/i,
  /enhanced/i,
];

const ARABIC_CHAR_RE = /[\u0600-\u06FF]/;

export function detectTextLang(text: string, fallback: VoiceLang = 'en'): VoiceLang {
  if (!text) return fallback;
  const matches = text.match(/[\u0600-\u06FF]/g);
  if (matches && matches.length >= 2) return 'ar';
  if (fallback === 'ar' && ARABIC_CHAR_RE.test(text)) return 'ar';
  return matches && matches.length > 0 && text.trim().length <= 18 ? 'ar' : fallback;
}

function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function pickClearVoice(lang: VoiceLang = 'en'): SpeechSynthesisVoice | null {
  const voices = getAvailableVoices();
  if (voices.length === 0) return null;

  if (lang === 'ar') {
    const arVoices = voices.filter(
      (v) =>
        /^ar([-_]|$)/i.test(v.lang) ||
        /arabic|العربية|عربي/i.test(v.name)
    );
    if (arVoices.length === 0) return null;

    for (const pattern of PREFERRED_ARABIC_PATTERNS) {
      const match = arVoices.find((v) => pattern.test(v.name));
      if (match) return match;
    }

    const sa = arVoices.find((v) => /^ar[-_]sa/i.test(v.lang));
    if (sa) return sa;
    const eg = arVoices.find((v) => /^ar[-_]eg/i.test(v.lang));
    if (eg) return eg;
    const ma = arVoices.find((v) => /^ar[-_]ma/i.test(v.lang));
    if (ma) return ma;
    const ae = arVoices.find((v) => /^ar[-_]ae/i.test(v.lang));
    if (ae) return ae;
    return arVoices[0] || null;
  }

  const enVoices = voices.filter((v) => /^en[-_]/i.test(v.lang) || v.lang.toLowerCase() === 'en');
  if (enVoices.length === 0) return null;

  for (const pattern of PREFERRED_ENGLISH_PATTERNS) {
    const match = enVoices.find((v) => pattern.test(v.name));
    if (match) return match;
  }

  const enUs = enVoices.find((v) => /^en[-_]us/i.test(v.lang));
  if (enUs) return enUs;
  const enGb = enVoices.find((v) => /^en[-_]gb/i.test(v.lang));
  if (enGb) return enGb;

  return enVoices[0] || null;
}

export function hasLocalArabicVoice(): boolean {
  return pickClearVoice('ar') !== null;
}

export function applyClearVoice(utterance: SpeechSynthesisUtterance, lang: VoiceLang = 'en'): string {
  const voice = pickClearVoice(lang);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
    return voice.name;
  }
  utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
  return lang === 'ar' ? 'Arabic' : 'English (US)';
}

export function getShortVoiceLabel(lang: VoiceLang = 'en'): string {
  if (lang === 'ar') {
    const voice = pickClearVoice('ar');
    if (!voice) return 'AR · Studio';
    const cleaned = voice.name
      .replace(/^Google\s+/i, '')
      .replace(/^Microsoft\s+/i, '')
      .replace(/\s*\(.*?\)\s*/g, '')
      .replace(/Online|Natural|Desktop|Arabic/gi, '')
      .trim();
    return cleaned ? `AR · ${cleaned.slice(0, 14)}` : 'AR · Studio';
  }
  const voice = pickClearVoice('en');
  if (!voice) return 'English';
  const cleaned = voice.name
    .replace(/^Google\s+/i, '')
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s*\(.*?\)\s*/g, '')
    .replace(/Online|Natural|Desktop|English/gi, '')
    .trim();
  return cleaned ? `EN · ${cleaned.slice(0, 14)}` : 'EN Voice';
}

// ── Studio Arabic Audio Playback (cached WAV blob from /api/tts) ──
const audioBlobUrlCache = new Map<string, string>();
let activeHtmlAudio: HTMLAudioElement | null = null;
let activeTtsAbort: AbortController | null = null;
let activeProgressRaf: number | null = null;

export function stopArabicTts(): void {
  if (activeProgressRaf !== null) {
    cancelAnimationFrame(activeProgressRaf);
    activeProgressRaf = null;
  }
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      activeHtmlAudio.currentTime = 0;
    } catch {
      // Ignore cleanup errors
    }
    activeHtmlAudio = null;
  }
}

interface PlayArabicOptions {
  rate?: number;
  voice?: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  onStart?: () => void;
  onWordRange?: (range: { start: number; end: number } | null) => void;
  onEnd?: () => void;
  onError?: () => void;
}

function buildWordRanges(text: string): { start: number; end: number; weight: number }[] {
  const ranges: { start: number; end: number; weight: number }[] = [];
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const word = match[0];
    ranges.push({
      start: match.index,
      end: match.index + word.length,
      weight: Math.max(2, word.length + 1),
    });
  }
  return ranges;
}

function playArabicBrowserFallback(text: string, options: PlayArabicOptions): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  applyClearVoice(utterance, 'ar');
  utterance.rate = options.rate || 0.92;

  utterance.onstart = () => options.onStart?.();
  utterance.onboundary = (event) => {
    if (event.name === 'word' || event.charIndex >= 0) {
      const start = event.charIndex;
      let len = typeof event.charLength === 'number' && event.charLength > 0 ? event.charLength : 0;
      if (!len) {
        const rest = text.slice(start);
        const m = rest.match(/^[\p{L}\p{M}\p{N}'’-]+/u);
        len = m ? m[0].length : 0;
      }
      if (len > 0) {
        options.onWordRange?.({ start, end: Math.min(text.length, start + len) });
      }
    }
  };
  utterance.onend = () => {
    options.onWordRange?.(null);
    options.onEnd?.();
  };
  utterance.onerror = (event) => {
    if (event.error === 'canceled' || event.error === 'interrupted') return;
    options.onWordRange?.(null);
    options.onError?.();
  };
  window.speechSynthesis.speak(utterance);
}

/**
 * Plays crystal-clear studio Arabic audio via /api/tts (with in-memory WAV cache)
 * and smooth real-time word highlighting. Falls back automatically to the best
 * installed browser Arabic voice if offline or unavailable.
 */
export async function playArabicTtsAudio(
  rawText: string,
  options: PlayArabicOptions = {}
): Promise<void> {
  const text = rawText.replace(/\s+/g, ' ').trim();
  if (!text) {
    options.onEnd?.();
    return;
  }

  stopArabicTts();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }

  const rate = Math.max(0.6, Math.min(1.8, options.rate || 0.95));
  const voice = options.voice || 'Kore';
  const cacheKey = `ar|${voice}|${text.slice(0, 1100)}`;

  let blobUrl = audioBlobUrlCache.get(cacheKey);
  if (!blobUrl) {
    const controller = new AbortController();
    activeTtsAbort = controller;
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 1100), lang: 'ar', voice }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      blobUrl = URL.createObjectURL(blob);
      if (audioBlobUrlCache.size >= 40) {
        const oldestKey = audioBlobUrlCache.keys().next().value;
        if (oldestKey) {
          const oldUrl = audioBlobUrlCache.get(oldestKey);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          audioBlobUrlCache.delete(oldestKey);
        }
      }
      audioBlobUrlCache.set(cacheKey, blobUrl);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Seamless fallback to best local Arabic voice
      playArabicBrowserFallback(text, { ...options, rate });
      return;
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  }

  const audio = new Audio(blobUrl);
  audio.playbackRate = rate;
  activeHtmlAudio = audio;

  const words = buildWordRanges(text);
  const totalWeight = words.reduce((sum, w) => sum + w.weight, 0) || 1;
  let lastWordIdx = -1;

  const tickWordHighlight = () => {
    if (activeHtmlAudio !== audio) return;
    if (!audio.paused && audio.duration && Number.isFinite(audio.duration) && words.length > 0) {
      const ratio = Math.max(0, Math.min(0.999, audio.currentTime / audio.duration));
      let acc = 0;
      const target = ratio * totalWeight;
      let foundIdx = 0;
      for (let i = 0; i < words.length; i += 1) {
        acc += words[i].weight;
        if (target <= acc) {
          foundIdx = i;
          break;
        }
      }
      if (foundIdx !== lastWordIdx) {
        lastWordIdx = foundIdx;
        options.onWordRange?.({ start: words[foundIdx].start, end: words[foundIdx].end });
      }
    }
    if (!audio.ended && !audio.paused && activeHtmlAudio === audio) {
      activeProgressRaf = requestAnimationFrame(tickWordHighlight);
    }
  };

  audio.onplay = () => {
    options.onStart?.();
    if (options.onWordRange && words.length > 0) {
      activeProgressRaf = requestAnimationFrame(tickWordHighlight);
    }
  };

  audio.onended = () => {
    if (activeHtmlAudio === audio) {
      activeHtmlAudio = null;
      if (activeProgressRaf !== null) {
        cancelAnimationFrame(activeProgressRaf);
        activeProgressRaf = null;
      }
      options.onWordRange?.(null);
      options.onEnd?.();
    }
  };

  audio.onerror = () => {
    if (activeHtmlAudio === audio) {
      activeHtmlAudio = null;
      if (activeProgressRaf !== null) {
        cancelAnimationFrame(activeProgressRaf);
        activeProgressRaf = null;
      }
      playArabicBrowserFallback(text, { ...options, rate });
    }
  };

  try {
    await audio.play();
  } catch {
    if (activeHtmlAudio === audio) {
      activeHtmlAudio = null;
      playArabicBrowserFallback(text, { ...options, rate });
    }
  }
}
