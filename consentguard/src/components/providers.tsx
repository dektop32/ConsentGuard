'use client';

import type { ReactNode } from 'react';
import { ThemeProvider } from '@/lib/client/theme';
import { ToastProvider } from '@/lib/client/toast';
import { AuthProvider } from '@/lib/client/auth';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>{children}</AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
