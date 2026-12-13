'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

type Tone = 'success' | 'error' | 'info';
interface Toast { id: number; tone: Tone; title: string; description?: string; action?: { label: string; href: string } }
interface ToastCtx {
  push: (t: Omit<Toast, 'id' | 'tone'> & { tone?: Tone }) => void;
}

const Ctx = createContext<ToastCtx>({ push: () => undefined });
export const useToast = () => useContext(Ctx);

/** Lightweight toast system. Toasts auto-dismiss, and error toasts stay a little longer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const push = useCallback<ToastCtx['push']>(
    (t) => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-3), { ...t, id, tone: t.tone ?? 'success' }]);
      setTimeout(() => dismiss(id), t.tone === 'error' ? 6500 : 4200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push }), [push]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-24 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 md:bottom-6" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? AlertTriangle : Info;
            const color = t.tone === 'success' ? 'text-granted' : t.tone === 'error' ? 'text-withdrawn' : 'text-brand-500';
            return (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, x: 40, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, transition: { duration: 0.15 } }}
                className="surface pointer-events-auto flex items-start gap-3 p-3.5 shadow-layered"
                role={t.tone === 'error' ? 'alert' : 'status'}
              >
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${color}`} strokeWidth={1.75} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t.title}</p>
                  {t.description && <p className="mt-0.5 text-xs text-[color:var(--muted)]">{t.description}</p>}
                  {t.action && (
                    <a href={t.action.href} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand-500 hover:underline">
                      {t.action.label}
                    </a>
                  )}
                </div>
                <button onClick={() => dismiss(t.id)} className="rounded-lg p-1 text-[color:var(--muted)] hover:bg-black/5 dark:hover:bg-white/10" aria-label="Dismiss notification">
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
