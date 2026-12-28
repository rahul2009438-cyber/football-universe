import type { Metadata } from 'next';
import './globals.css';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'Football Universe — Global Club Auction & AI Squad Builder',
  description:
    'Select real-world football clubs, compete in 10-manager real-time multiplayer auctions with AI strategists, build tactical squads, and get explainable AI tactical analysis without synthetic player OVR scores.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased selection:bg-amber-400/30 selection:text-amber-100">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}