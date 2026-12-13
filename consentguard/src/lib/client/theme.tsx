'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
interface ThemeCtx {
  choice: ThemeChoice;
  resolved: 'light' | 'dark';
  setChoice: (c: ThemeChoice) => void;
}

const Ctx = createContext<ThemeCtx>({ choice: 'system', resolved: 'light', setChoice: () => undefined });
const KEY = 'cg-theme';

/** Applies the `dark` class to <html>, follows the OS when set to system, and persists the choice. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>('system');
  const [resolved, setResolved] = useState<'light' | 'dark'>('light');

  const apply = useCallback((c: ThemeChoice) => {
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const r = c === 'system' ? (sysDark ? 'dark' : 'light') : c;
    document.documentElement.classList.toggle('dark', r === 'dark');
    setResolved(r);
  }, []);

  useEffect(() => {
    const saved = (localStorage.getItem(KEY) as ThemeChoice | null) ?? 'system';
    setChoiceState(saved);
    apply(saved);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if ((localStorage.getItem(KEY) ?? 'system') === 'system') apply('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [apply]);

  const setChoice = useCallback(
    (c: ThemeChoice) => {
      localStorage.setItem(KEY, c);
      setChoiceState(c);
      apply(c);
    },
    [apply],
  );

  return <Ctx.Provider value={{ choice, resolved, setChoice }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/** Inline script that sets the theme class before first paint, avoiding a flash of the wrong theme. */
export const themeInitScript = `(function(){try{var c=localStorage.getItem('cg-theme')||'system';var d=c==='dark'||(c==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
