import {
  AlignJustify,
  AlignLeft,
  BookOpen,
  Eye,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  ScrollText,
  Sun,
  X,
} from 'lucide-react';
import type { ReaderPreferences } from '../hooks/useReaderStore';
import type {
  ReaderFont,
  ReaderPageWidth,
  ReaderReadingMode,
  ReaderSidePadding,
  ReaderTextAlign,
  ReaderTheme,
  TranslationLanguage,
} from '../types/book';

interface SettingsModalProps {
  prefs: ReaderPreferences;
  onUpdatePrefs: (patch: Partial<ReaderPreferences>) => void;
  onResetPrefs: () => void;
  onClose: () => void;
}

const FONT_OPTIONS: { id: ReaderFont; label: string; sampleClass: string; desc: string }[] = [
  { id: 'lora', label: 'Lora', sampleClass: 'font-book', desc: 'Classic Novel' },
  { id: 'fraunces', label: 'Fraunces', sampleClass: 'font-display', desc: 'Editorial' },
  { id: 'merriweather', label: 'Merriweather', sampleClass: 'font-merriweather', desc: 'Crisp Serif' },
  { id: 'garamond', label: 'Garamond', sampleClass: 'font-garamond', desc: 'Literary' },
  { id: 'sans', label: 'Jakarta', sampleClass: 'font-ui', desc: 'Modern Sans' },
];

const THEME_OPTIONS: { id: ReaderTheme; label: string; previewClass: string }[] = [
  { id: 'light', label: 'Ivory', previewClass: 'bg-white text-[#1E1B18] border-[#E6E0D4]' },
  { id: 'sepia', label: 'Sepia', previewClass: 'bg-[#F6EFE2] text-[#2D2419] border-[#D9CCB4]' },
  { id: 'sage', label: 'Sage', previewClass: 'bg-[#E9F0E6] text-[#1F2C20] border-[#C7D4C2]' },
  { id: 'dark', label: 'Night', previewClass: 'bg-[#181614] text-[#EAE4DC] border-[#342F28]' },
  { id: 'oled', label: 'OLED', previewClass: 'bg-black text-[#D7D2CA] border-[#262626]' },
];

const PAGE_WIDTH_OPTIONS: { id: ReaderPageWidth; label: string }[] = [
  { id: 'narrow', label: 'Narrow' },
  { id: 'classic', label: 'Classic' },
  { id: 'wide', label: 'Wide' },
];

const PADDING_OPTIONS: { id: ReaderSidePadding; label: string }[] = [
  { id: 'compact', label: 'Compact' },
  { id: 'normal', label: 'Balanced' },
  { id: 'generous', label: 'Wide' },
];

const PAGE_DENSITY_OPTIONS = [
  { value: 8, label: '8 para (Short Pages)' },
  { value: 10, label: '10 para (Balanced)' },
  { value: 16, label: '16 para (Longer)' },
  { value: 30, label: '30 para (Dense)' },
];

const TRANSLATE_LANG_OPTIONS: { id: TranslationLanguage; label: string }[] = [
  { id: 'ar', label: 'العربية' },
  { id: 'darija', label: 'الدارجة' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'es', label: 'Español' },
];

const SPEECH_RATE_OPTIONS = [
  { value: 0.75, label: '0.75×' },
  { value: 1, label: '1.0×' },
  { value: 1.25, label: '1.25×' },
  { value: 1.5, label: '1.5×' },
];

const PREVIEW_FONT_CLASS: Record<ReaderFont, string> = {
  lora: 'font-book',
  fraunces: 'font-display',
  merriweather: 'font-merriweather',
  garamond: 'font-garamond',
  sans: 'font-ui',
};

const PREVIEW_THEME_CLASS: Record<ReaderTheme, string> = {
  light: 'bg-white text-[#1E1B18] border-[#E6E0D4]',
  sepia: 'bg-[#F6EFE2] text-[#2D2419] border-[#E2D6C1]',
  sage: 'bg-[#E9F0E6] text-[#1F2C20] border-[#C7D4C2]',
  dark: 'bg-[#181614] text-[#EAE4DC] border-[#342F28]',
  oled: 'bg-black text-[#D7D2CA] border-[#262626]',
};

const PREVIEW_PADDING_CLASS: Record<ReaderSidePadding, string> = {
  compact: 'px-3 py-4',
  normal: 'px-5 py-5',
  generous: 'px-8 py-6',
};

export function SettingsModal({
  prefs,
  onUpdatePrefs,
  onResetPrefs,
  onClose,
}: SettingsModalProps) {
  const brightnessVal = prefs.brightness ?? 100;
  const warmthVal = prefs.warmth ?? 0;
  const letterSpacingVal = prefs.letterSpacing ?? 0;
  const paragraphSpacingVal = prefs.paragraphSpacing ?? 20;
  const sidePaddingVal: ReaderSidePadding = prefs.sidePadding || 'normal';
  const readingModeVal: ReaderReadingMode = prefs.readingMode || 'paged';

  const dimOpacity = Math.max(0, Math.min(0.6, ((100 - brightnessVal) / 100) * 0.72));
  const warmthOpacity = Math.max(0, Math.min(0.32, (warmthVal / 100) * 0.6));

  return (
    <div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Reading Comfort Studio
            </h2>
            <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">
              Tune paper theme, light warmth, brightness, spacing, margins, and reading behavior
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 text-[#6E675F] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Controls */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Live Preview with Dimness & Eye-Comfort Tint */}
          <div
            className={`relative rounded-2xl border overflow-hidden transition-colors ${PREVIEW_THEME_CLASS[prefs.theme]}`}
          >
            <div className={PREVIEW_PADDING_CLASS[sidePaddingVal]}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C48332] mb-2">
                Live Reading Preview
              </p>
              <p
                style={{
                  fontSize: `${prefs.fontSize}px`,
                  lineHeight: prefs.lineHeight,
                  letterSpacing: `${letterSpacingVal}em`,
                  marginBottom: `${paragraphSpacingVal}px`,
                  textAlign: prefs.textAlign,
                }}
                className={`${PREVIEW_FONT_CLASS[prefs.font]} ${prefs.showDropCap ? 'reader-dropcap' : ''}`}
              >
                It was the calm of a quiet room, shaped exactly to your eyes — adjust light, margins, and flow until every page disappears.
              </p>
              <p
                style={{
                  fontSize: `${prefs.fontSize}px`,
                  lineHeight: prefs.lineHeight,
                  letterSpacing: `${letterSpacingVal}em`,
                  textAlign: prefs.textAlign,
                }}
                className={`${PREVIEW_FONT_CLASS[prefs.font]} ${prefs.focusMode ? 'opacity-45' : ''}`}
              >
                Tap words anytime for meanings and translations, or pause taps for pure uninterrupted reading.
              </p>
            </div>
            {warmthOpacity > 0 && (
              <div
                className="pointer-events-none absolute inset-0 bg-amber-400 mix-blend-multiply"
                style={{ opacity: warmthOpacity }}
              />
            )}
            {dimOpacity > 0 && (
              <div
                className="pointer-events-none absolute inset-0 bg-black"
                style={{ opacity: dimOpacity }}
              />
            )}
          </div>

          {/* 1. Paper Theme (5 Comfort Presets) */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Paper Theme
            </label>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {THEME_OPTIONS.map((item) => {
                const active = prefs.theme === item.id;
                const isDarkChip = item.id === 'dark' || item.id === 'oled';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ theme: item.id })}
                    className={`min-h-[46px] px-1.5 py-2 rounded-2xl border text-[11px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 transition-all cursor-pointer ${item.previewClass} ${
                      active ? 'ring-2 ring-[#C48332]' : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {isDarkChip ? <Moon className="w-3.5 h-3.5 shrink-0" /> : <Sun className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Eye Comfort: Brightness & Blue-Light Warmth */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] p-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5 text-[#C48332]" />
                  <span>Page Brightness</span>
                </span>
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                  {brightnessVal}%
                </span>
              </div>
              <input
                type="range"
                min={45}
                max={100}
                step={5}
                value={brightnessVal}
                onChange={(e) => onUpdatePrefs({ brightness: Number(e.target.value) })}
                aria-label="Page brightness"
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#C48332]" />
                  <span>Warm Eye Filter</span>
                </span>
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                  {warmthVal}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                step={5}
                value={warmthVal}
                onChange={(e) => onUpdatePrefs({ warmth: Number(e.target.value) })}
                aria-label="Warm eye comfort filter"
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>
          </div>

          {/* 3. Font Style */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Typeface / Font Style
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {FONT_OPTIONS.map((f) => {
                const active = prefs.font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ font: f.id })}
                    className={`p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#1E1B18] dark:text-[#FAF8F4]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614] text-[#1E1B18] dark:text-[#FAF8F4] hover:border-[#C48332]'
                    }`}
                  >
                    <p className={`${f.sampleClass} text-base font-semibold leading-tight`}>Aa</p>
                    <p className="text-xs font-semibold mt-1 truncate">{f.label}</p>
                    <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93] truncate">{f.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Font Size (14–32px) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Text Size
              </label>
              <span className="text-xs font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                {prefs.fontSize}px
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ fontSize: Math.max(14, prefs.fontSize - 1) })}
                aria-label="Decrease font size"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614] flex items-center justify-center hover:border-[#C48332] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={14}
                max={32}
                step={1}
                value={prefs.fontSize}
                onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
                aria-label="Text size slider"
                className="flex-1 accent-[#C48332] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onUpdatePrefs({ fontSize: Math.min(32, prefs.fontSize + 1) })}
                aria-label="Increase font size"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614] flex items-center justify-center hover:border-[#C48332] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 5. Fine Typography Sliders: Line Height, Letter Spacing, Paragraph Gap */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">Line Height</label>
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                  {prefs.lineHeight.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1.3}
                max={2.5}
                step={0.1}
                value={prefs.lineHeight}
                onChange={(e) => onUpdatePrefs({ lineHeight: Number(e.target.value) })}
                aria-label="Line height"
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">Letter Spacing</label>
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                  {letterSpacingVal > 0 ? `+${letterSpacingVal.toFixed(2)}` : letterSpacingVal.toFixed(2)}em
                </span>
              </div>
              <input
                type="range"
                min={-0.02}
                max={0.1}
                step={0.01}
                value={letterSpacingVal}
                onChange={(e) => onUpdatePrefs({ letterSpacing: Number(e.target.value) })}
                aria-label="Letter spacing"
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <label className="font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">Paragraph Gap</label>
                <span className="font-semibold text-[#A86D24] dark:text-[#E2A856] tabular-nums">
                  {paragraphSpacingVal}px
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={40}
                step={2}
                value={paragraphSpacingVal}
                onChange={(e) => onUpdatePrefs({ paragraphSpacing: Number(e.target.value) })}
                aria-label="Paragraph spacing"
                className="w-full accent-[#C48332] cursor-pointer"
              />
            </div>
          </div>

          {/* 6. Flow Mode, Alignment, Margins & Width */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Reading Flow
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'paged', label: 'Pages', icon: BookOpen },
                    { id: 'scroll', label: 'Continuous Scroll', icon: ScrollText },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ readingMode: item.id })}
                      className={`py-2 px-2.5 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        readingModeVal === item.id
                          ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                          : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Text Alignment
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'left', label: 'Natural', icon: AlignLeft },
                    { id: 'justify', label: 'Justified', icon: AlignJustify },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdatePrefs({ textAlign: item.id as ReaderTextAlign })}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer ${
                        prefs.textAlign === item.id
                          ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                          : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Column Width
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PAGE_WIDTH_OPTIONS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ pageWidth: w.id })}
                    className={`py-2 px-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      prefs.pageWidth === w.id
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Side Margins
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PADDING_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ sidePadding: m.id })}
                    className={`py-2 px-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      sidePaddingVal === m.id
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {readingModeVal === 'paged' && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Page Density
                </label>
                <select
                  value={prefs.paragraphsPerPage}
                  onChange={(e) => onUpdatePrefs({ paragraphsPerPage: Number(e.target.value) })}
                  aria-label="Paragraphs per page"
                  className="w-full h-10 px-3 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] focus:outline-none focus:ring-2 focus:ring-[#C48332]"
                >
                  {PAGE_DENSITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 7. Translation & Audio Preferences */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F0ECE3] dark:border-[#342F28]">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Default Translation Language
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {TRANSLATE_LANG_OPTIONS.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ defaultTranslateLang: lang.id })}
                    className={`min-h-[40px] py-2 px-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                      prefs.defaultTranslateLang === lang.id
                        ? 'border-[#C48332] bg-[#C48332] text-white'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Read-Aloud Speed
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {SPEECH_RATE_OPTIONS.map((sp) => (
                  <button
                    key={sp.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ speechRate: sp.value })}
                    className={`py-2 px-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                      prefs.speechRate === sp.value
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 8. Reading Comfort Toggles */}
          <div className="space-y-3 pt-2 border-t border-[#F0ECE3] dark:border-[#342F28]">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Tap word to define & translate
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                  Turn off when you want to read smoothly without accidental popups
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.tapToDefine !== false}
                onChange={(e) => onUpdatePrefs({ tapToDefine: e.target.checked })}
                className="w-5 h-5 accent-[#C48332] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Paragraph Focus Mode
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                  Gently dim surrounding paragraphs so your eyes stay locked on what you’re reading
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(prefs.focusMode)}
                onChange={(e) => onUpdatePrefs({ focusMode: e.target.checked })}
                className="w-5 h-5 accent-[#C48332] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Auto-translate word on tap
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                  Automatically translate tapped words into your default language
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.autoTranslateOnTap}
                onChange={(e) => onUpdatePrefs({ autoTranslateOnTap: e.target.checked })}
                className="w-5 h-5 accent-[#C48332] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Chapter Opening Drop Cap
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                  Large decorative capital letter at the start of chapters
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.showDropCap}
                onChange={(e) => onUpdatePrefs({ showDropCap: e.target.checked })}
                className="w-5 h-5 accent-[#C48332] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                  Show Reader Helper Tip Bar
                </p>
                <p className="text-[11px] text-[#6E675F] dark:text-[#A79E93]">
                  Display tap/highlight hints above the chapter prose
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.showReaderTips}
                onChange={(e) => onUpdatePrefs({ showReaderTips: e.target.checked })}
                className="w-5 h-5 accent-[#C48332] cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-between gap-3 shrink-0 bg-[#FAF8F4] dark:bg-[#1B1815]">
          <button
            type="button"
            onClick={onResetPrefs}
            className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold text-[#6E675F] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
