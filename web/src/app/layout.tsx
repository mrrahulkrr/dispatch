import type { Metadata, Viewport } from 'next';
import { Geist, Fraunces } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/Sidebar';
import { DeskBar } from '@/components/DeskBar';
import { BackendStatusBanner } from '@/components/BackendStatusBanner';
import { RegionProvider } from '@/lib/region-context';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const fraunces = Fraunces({
  variable: '--font-fraunces',
  subsets: ['latin'],
  style: ['normal', 'italic'],
});

export const metadata: Metadata = {
  title: 'Dispatch | Verified Intelligence Briefings',
  description:
    'Track and analyze regulatory, financial, and research intelligence with claim-level verification against source text.',
};

export const viewport: Viewport = {
  themeColor: '#141618',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-background">
      <body
        className={`${geistSans.variable} ${fraunces.variable} antialiased min-h-screen flex bg-background text-foreground`}
      >
        <RegionProvider>
          <Sidebar />
          <main className="relative flex h-screen flex-1 flex-col overflow-hidden pt-14 lg:pt-0">
            <DeskBar />
            <div className="relative flex-1 overflow-y-auto px-4 py-7 sm:px-10 sm:py-9">
              <BackendStatusBanner />
              {children}
            </div>
          </main>
        </RegionProvider>
      </body>
    </html>
  );
}
