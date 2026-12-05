import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { applyUpdate, onUpdateReady } from '../pwaUpdate.js';

/** Shown when a new version of the app has been downloaded. Nothing reloads until the user taps Update. */
export function UpdateBanner() {
  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => onUpdateReady(setReady), []);
  if (!ready || hidden) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-[#0F3D2E] px-4 py-3 text-white shadow-lg">
      <RefreshCw className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 text-[13px] leading-snug">A new version is ready. Finish what you are typing, then update.</span>
      <button type="button" onClick={applyUpdate} className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#0F3D2E]">
        Update
      </button>
      <button type="button" onClick={() => setHidden(true)} className="shrink-0 text-[12px] text-white/75 underline">
        Later
      </button>
    </div>
  );
}
