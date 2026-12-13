import { AppShell } from '@/components/app-shell';

/** Every signed-in page shares the shell (sidebar, top bar, mobile tabs). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
