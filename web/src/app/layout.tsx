import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/Sidebar';
import { DeskBar } from '@/components/DeskBar';
import { BackendStatusBanner } from '@/components/BackendStatusBanner';
import { RegionProvider } from '@/lib/region-context';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const bricolage = Bricolage_Grotesque({
  variable: '--font-bricolage',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Dispatch — your verified morning brief',
  description:
    'Dispatch reads official filings and research, keeps what matters, and writes you a short brief where every claim is matched word-for-word to its source.',
};

export const viewport: Viewport = {
  themeColor: '#f0f6f1',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-background">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} antialiased min-h-screen flex bg-background text-foreground`}
      >
        <RegionProvider>
          <Sidebar />
          <main className="relative flex h-screen flex-1 flex-col overflow-hidden pt-14 lg:pt-0">
            <DeskBar />
            <div className="relative flex-1 overflow-y-auto px-4 pb-10 pt-6 sm:px-8 sm:pt-8">
              <BackendStatusBanner />
              {children}
            </div>
          </main>
        </RegionProvider>
      </body>
    </html>
  );
}
