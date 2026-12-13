'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { copyText } from '@/lib/client/format';

/** Icon button that copies a value and shows a brief tick. */
export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.stopPropagation();
        if (await copyText(value)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
      aria-label={done ? 'Copied' : label}
      title={label}
      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[color:var(--muted)] hover:bg-black/5 hover:text-[color:var(--fg)] dark:hover:bg-white/10"
    >
      {done ? <Check className="h-3.5 w-3.5 text-granted" strokeWidth={2} /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />}
    </button>
  );
}
