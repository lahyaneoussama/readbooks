import { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'panel' | 'splash';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={handleInstallClick}
          aria-label="Download R-Books App"
          title="Download R-Books App"
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3 rounded-xl border border-[#E6E0D4] dark:border-[#342F28] bg-white dark:bg-[#221F1B] hover:border-[#C48332] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#C48332] shrink-0" />
          <span className="hidden sm:inline">Install App</span>
        </button>
      )}

      {variant === 'splash' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/20 text-[#FAF8F4] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-2"
        >
          <Download className="w-4 h-4 text-[#E2A856]" />
          <span>Install App</span>
        </button>
      )}

      {variant === 'panel' && (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FDF4E7] dark:bg-[#36291A] border border-[#C48332]/50 hover:border-[#C48332] text-[#A86D24] dark:text-[#E2A856] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Download R-Books App to Home Screen</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white dark:bg-[#221F1B] border-t sm:border border-[#E6E0D4] dark:border-[#342F28] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-safe shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#1E1B18] border border-[#C48332]/40 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5 text-[#E2A856]" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#1E1B18] dark:text-[#FAF8F4]">
                    Install R-Books App
                  </h3>
                  <p className="text-xs text-[#6E675F] dark:text-[#A79E93]">
                    Open directly from your home screen like a native app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#6E675F] hover:text-[#1E1B18] dark:hover:text-[#FAF8F4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#1E1B18] dark:text-[#FAF8F4] bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-4">
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#C48332] shrink-0">1.</span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline" /></strong> button in your Safari toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#C48332] shrink-0">2.</span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#1E1B18] dark:text-[#FAF8F4] bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] rounded-2xl p-4">
                {isInIframe && (
                  <li className="flex items-start gap-2.5">
                    <span className="font-bold text-[#C48332] shrink-0">1.</span>
                    <span>
                      Open the <strong>R-Books</strong> app link directly in Chrome or Edge outside preview.
                    </span>
                  </li>
                )}
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#C48332] shrink-0">{isInIframe ? '2.' : '1.'}</span>
                  <span>
                    Tap the browser menu <strong>(⋮)</strong> in the top-right corner or the install icon in the address bar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#C48332] shrink-0">{isInIframe ? '3.' : '2.'}</span>
                  <span>
                    Choose <strong>Install app</strong> or <strong>Add to Home screen</strong> so R-Books launches directly from your device.
                  </span>
                </li>
              </ol>
            )}

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FAF8F4] dark:bg-[#181614] border border-[#E6E0D4] dark:border-[#342F28] hover:border-[#C48332] text-xs font-semibold text-[#1E1B18] dark:text-[#FAF8F4] flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-[#C48332]" />}
                <span>{copied ? 'App Link Copied!' : 'Copy App Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C48332] hover:bg-[#A86D24] text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
