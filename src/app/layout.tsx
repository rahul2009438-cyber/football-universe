import type { Metadata } from 'next';
import './globals.css';
import { AppShell } from '@/components/AppShell';
import { ThemeArtProvider } from '@/components/ThemeArtProvider';

export const metadata: Metadata = {
  title: 'Football Universe 2.0 — Global Club Auction & AI Squad Builder',
  description:
    'Select real-world football clubs with verified crests, compete in 3 multiplayer auction modes against friends, online rivals & smart AI managers, build tactical squads, and get explainable AI analysis with zero OVR scores.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen antialiased selection:bg-amber-400/30 selection:text-amber-100">
        <ThemeArtProvider>
          <AppShell>{children}</AppShell>
        </ThemeArtProvider>
      </body>
    </html>
  );
}
