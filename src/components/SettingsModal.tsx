import { AlignJustify, AlignLeft, Minus, Moon, Plus, RotateCcw, Sun, X } from 'lucide-react';
import type { ReaderPreferences } from '../hooks/useReaderStore';
import type {
  ReaderFont,
  ReaderPageWidth,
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
  { id: 'light', label: 'Ivory Light', previewClass: 'bg-white text-[#1E1B18] border-[#E6E0D4]' },
  { id: 'sepia', label: 'Warm Sepia', previewClass: 'bg-[#F6EFE2] text-[#2D2419] border-[#E2D6C1]' },
  { id: 'dark', label: 'Night Ink', previewClass: 'bg-[#181614] text-[#EAE4DC] border-[#342F28]' },
];

const LINE_HEIGHT_OPTIONS = [
  { value: 1.5, label: 'Compact (1.5)' },
  { value: 1.8, label: 'Balanced (1.8)' },
  { value: 2.1, label: 'Airy (2.1)' },
];

const PAGE_WIDTH_OPTIONS: { id: ReaderPageWidth; label: string }[] = [
  { id: 'narrow', label: 'Focused' },
  { id: 'classic', label: 'Classic' },
  { id: 'wide', label: 'Wide' },
];

const PAGE_DENSITY_OPTIONS = [
  { value: 8, label: '8 para (Ultra Fast)' },
  { value: 10, label: '10 para (Balanced)' },
  { value: 16, label: '16 para (Longer)' },
  { value: 30, label: '30 para (Full)' },
];

const TRANSLATE_LANG_OPTIONS: { id: TranslationLanguage; label: string }[] = [
  { id: 'ar', label: 'العربية' },
  { id: 'darija', label: 'الدارجة' },
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'es', label: 'Español' },
];

const SPEECH_RATE_OPTIONS = [
  { value: 0.75, label: '0.75× Slow' },
  { value: 1, label: '1.0× Normal' },
  { value: 1.25, label: '1.25× Fast' },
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
  dark: 'bg-[#181614] text-[#EAE4DC] border-[#342F28]',
};

export function SettingsModal({
  prefs,
  onUpdatePrefs,
  onResetPrefs,
  onClose,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#221F1B] border border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E6E0D4] dark:border-[#342F28] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Reading & App Settings
            </h2>
            <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">
              Customize font style, size, spacing, theme, translation, and audio speed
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
          {/* Live Preview */}
          <div className={`rounded-2xl border p-4 sm:p-5 transition-colors ${PREVIEW_THEME_CLASS[prefs.theme]}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C48332] mb-2">
              Live Reading Preview
            </p>
            <p
              style={{
                fontSize: `${prefs.fontSize}px`,
                lineHeight: prefs.lineHeight,
                textAlign: prefs.textAlign,
              }}
              className={`${PREVIEW_FONT_CLASS[prefs.font]} ${prefs.showDropCap ? 'reader-dropcap' : ''}`}
            >
              It was the best of times, it was the light of calm morning study — tap any unfamiliar English word to reveal meanings, audio, or instant translation.
            </p>
          </div>

          {/* 1. Theme */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
              Appearance & Paper Theme
            </label>
            <div className="grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((item) => {
                const active = prefs.theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ theme: item.id })}
                    className={`min-h-[44px] px-2 py-2.5 sm:p-3 rounded-2xl border text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${item.previewClass} ${
                      active ? 'ring-2 ring-[#C48332]' : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {item.id === 'dark' ? <Moon className="w-3.5 h-3.5 shrink-0" /> : <Sun className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Font Style ("now3 dyal katba") */}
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

          {/* 3. Font Size ("taile dyal katba") */}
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
                max={28}
                step={1}
                value={prefs.fontSize}
                onChange={(e) => onUpdatePrefs({ fontSize: Number(e.target.value) })}
                aria-label="Text size slider"
                className="flex-1 accent-[#C48332] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onUpdatePrefs({ fontSize: Math.min(28, prefs.fontSize + 1) })}
                aria-label="Increase font size"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614] flex items-center justify-center hover:border-[#C48332] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 4. Line Spacing, Page Width & Text Alignment */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Line Spacing
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {LINE_HEIGHT_OPTIONS.map((lh) => (
                  <button
                    key={lh.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ lineHeight: lh.value })}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                      prefs.lineHeight === lh.value
                        ? 'border-[#C48332] bg-[#FDF4E7] dark:bg-[#36291A] text-[#A86D24] dark:text-[#E2A856]'
                        : 'border-[#E6E0D4] dark:border-[#342F28] bg-[#FAF8F4] dark:bg-[#181614]'
                    }`}
                  >
                    {lh.label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Text Alignment
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'left', label: 'Left Aligned', icon: AlignLeft },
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

          {/* 5. Column Width & Page Density */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                Reading Column Width
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {PAGE_WIDTH_OPTIONS.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdatePrefs({ pageWidth: w.id })}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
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
                Paragraphs per Page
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
          </div>

          {/* 6. Translation & Audio Preferences */}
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
                Pronunciation & Read-Aloud Speed
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEECH_RATE_OPTIONS.map((sp) => (
                  <button
                    key={sp.value}
                    type="button"
                    onClick={() => onUpdatePrefs({ speechRate: sp.value })}
                    className={`py-2 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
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

          {/* 7. Behavior Toggles */}
          <div className="space-y-3 pt-2 border-t border-[#F0ECE3] dark:border-[#342F28]">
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
