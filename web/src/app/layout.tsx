import type { Metadata, Viewport } from 'next';
import { Geist, Newsreader } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/Sidebar';
import { BackendStatusBanner } from '@/components/BackendStatusBanner';
import { RegionProvider } from '@/lib/region-context';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const newsreader = Newsreader({
  variable: '--font-newsreader',
  subsets: ['latin'],
  style: ['normal', 'italic'],
});

export const metadata: Metadata = {
  title: 'Dispatch | Verified Intelligence Briefings',
  description:
    'Track and analyze regulatory, financial, and research intelligence with claim-level verification against source text.',
};

export const viewport: Viewport = {
  themeColor: '#1e2940',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark bg-background">
      <body
        className={`${geistSans.variable} ${newsreader.variable} antialiased min-h-screen flex bg-background text-foreground`}
      >
        <RegionProvider>
          <Sidebar />
          <main className="flex-1 flex flex-col h-screen overflow-hidden relative pt-14 lg:pt-0">
            <div className="flex-1 overflow-y-auto px-4 py-7 sm:px-10 sm:py-9 relative">
              <BackendStatusBanner />
              {children}
            </div>
          </main>
        </RegionProvider>
      </body>
    </html>
  );
}
