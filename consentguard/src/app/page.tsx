import { redirect } from 'next/navigation';

/** The landing experience lives on /login (split-screen hero + sign-in). */
export default function Home() {
  redirect('/login');
}
