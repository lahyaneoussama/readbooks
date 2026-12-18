import { ArrowRight, BookOpen, Compass, GraduationCap, Highlighter, Languages, LogIn } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface WelcomeSplashProps {
  onStartReading: () => void;
  onSelectLevel: (level: string) => void;
  onOpenBrowse: () => void;
  onSignIn: () => void;
  isSignedIn: boolean;
  userName?: string | null;
}

const ENTRY_LEVELS = [
  { id: 'A1', title: 'A1 Beginner', subtitle: 'Short & clear stories' },
  { id: 'A2', title: 'A2 Elementary', subtitle: 'Everyday classic tales' },
  { id: 'B1', title: 'B1 Intermediate', subtitle: 'Adventure & novels' },
  { id: 'B2', title: 'B2 Upper-Int', subtitle: 'Modern & classic prose' },
];

export function WelcomeSplash({
  onStartReading,
  onSelectLevel,
  onOpenBrowse,
  onSignIn,
  isSignedIn,
  userName,
}: WelcomeSplashProps) {
  return (
    <div className="min-h-screen bg-[#1B1915] text-[#FAF8F4] flex flex-col justify-between relative overflow-hidden">
      {/* Atmospheric Editorial Backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/src/assets/images/reader_welcome_art_1797605233944.jpg"
          alt="Warm reading sanctuary with open book"
          className="w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#171511]/85 via-[#1B1915]/75 to-[#141210]" />
      </div>

      {/* Top Entrance Header */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-8 pt-4 sm:pt-8 flex items-center justify-between gap-3">
        <BrandLogo size="md" tone="light" />
        <div className="flex items-center gap-2.5 sm:gap-3">
          {!isSignedIn ? (
            <button
              type="button"
              onClick={onSignIn}
              className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl border border-white/20 bg-white/5 hover:bg-white/15 text-xs font-semibold text-[#FAF8F4] transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#E2A856]" />
              <span>Sign In</span>
            </button>
          ) : (
            <span className="text-xs text-[#D6CEBE] whitespace-nowrap max-w-[110px] truncate">
              Welcome, {userName || 'Reader'}
            </span>
          )}
          <button
            type="button"
            onClick={onStartReading}
            className="min-h-[40px] px-2 text-xs font-semibold text-[#E2A856] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Main Entrance Hero Content */}
      <main className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-4 sm:space-y-6 animate-lectora-enter">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#E2A856]">
            Free English &amp; Arabic Reading Sanctuary
          </p>

          <h1 className="font-display text-2xl sm:text-5xl lg:text-[54px] font-semibold leading-[1.14] text-[#FAF8F4] [text-wrap:balance]">
            Reading Is A Conversation — All Books Talk, But A Good Book Listens As Well
          </h1>

          <p className="text-xs sm:text-base text-[#D6CEBE] max-w-xl leading-relaxed">
            Explore 80+ curated English &amp; Arabic classics, novels (Riwayat), and graded A1–B2 stories plus 70,000+ free Gutenberg titles. Tap any word to define or translate between English, Arabic, Darija, French, or Spanish.
          </p>

          {/* Primary Actions */}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
            <button
              type="button"
              onClick={onStartReading}
              className="h-12 px-6 sm:px-7 rounded-2xl bg-[#C48332] hover:bg-[#D59442] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-lg shadow-black/25 cursor-pointer whitespace-nowrap"
            >
              <span>Start Reading</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenBrowse}
              className="h-12 px-5 sm:px-6 rounded-2xl border border-white/20 bg-white/8 hover:bg-white/15 text-[#FAF8F4] text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-[#E2A856]" />
              <span>Browse 70,000+ Books</span>
            </button>

            <PWAInstallButton variant="splash" />
          </div>

          {/* Highlight Capabilities Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 pt-3 sm:pt-4 border-t border-white/12 text-xs text-[#D6CEBE]">
            <div className="flex items-center gap-2.5">
              <GraduationCap className="w-4 h-4 text-[#E2A856] shrink-0" />
              <span>English A1–B2 &amp; Arabic Novels</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Languages className="w-4 h-4 text-[#E2A856] shrink-0" />
              <span>Word meanings &amp; Darija/Arabic</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Highlighter className="w-4 h-4 text-[#E2A856] shrink-0" />
              <span>Color highlighter &amp; notes</span>
            </div>
          </div>
        </div>

        {/* Right Side: Visual Book Showcase & Quick Level Picker */}
        <div className="lg:col-span-5 space-y-4 animate-lectora-enter">
          <div className="rounded-3xl overflow-hidden border border-white/15 bg-[#25211C]/90 backdrop-blur-md shadow-2xl">
            <div className="relative h-36 sm:h-56 overflow-hidden">
              <img
                src="/src/assets/images/hero_reading_sanctuary_1797605234246.jpg"
                alt="Curated classic English novels"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#25211C] via-black/25 to-transparent flex items-end p-4 sm:p-5">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-4 h-4 text-[#E2A856]" />
                  <span className="text-xs font-semibold tracking-wide text-[#FAF8F4]">
                    Pick Your English Level to Begin
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 grid grid-cols-2 gap-2 sm:gap-2.5">
              {ENTRY_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => onSelectLevel(lvl.id)}
                  className="min-h-[60px] p-2.5 sm:p-3 rounded-2xl bg-white/6 hover:bg-[#C48332]/25 border border-white/12 hover:border-[#E2A856] text-left transition-all cursor-pointer group"
                >
                  <p className="font-display text-xs sm:text-sm font-semibold text-[#FAF8F4] group-hover:text-[#E2A856] transition-colors">
                    {lvl.title}
                  </p>
                  <p className="text-[11px] text-[#B8AFA4] mt-0.5 line-clamp-1">{lvl.subtitle}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Entrance Footer */}
      <footer className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-8 pb-5 sm:pb-6 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#9E9589]">
        <span>Free English &amp; Arabic literature library · No subscription required</span>
        <span>Customizable typography, themes &amp; read-aloud</span>
      </footer>
    </div>
  );
}
