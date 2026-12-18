import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-50 inline-flex items-center gap-2 rounded-xl bg-[#1E1B18] dark:bg-[#2C2721] border border-[#C48332]/60 px-3.5 py-2 text-xs font-semibold text-[#FAF8F4] shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#E2A856] shrink-0" />
      <span>Offline Mode — Cached books &amp; notes stay available</span>
    </div>
  );
}
