import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Sidebar } from '@/components/Sidebar';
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

export const metadata: Metadata = {
  title: 'Dispatch | AI Intelligence Briefing',
  description: 'Track and analyze regulatory, financial, and research intelligence.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased min-h-screen flex bg-background text-foreground`}
      >
        <RegionProvider>
          <Sidebar />
          <main className="flex-1 flex flex-col h-screen overflow-hidden relative pt-14 lg:pt-0">
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808010_1px,transparent_1px),linear-gradient(to_bottom,#80808010_1px,transparent_1px)] bg-[size:24px_24px] pointer-events-none"></div>
            <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 relative z-10">
              <BackendStatusBanner />
              {children}
            </div>
          </main>
        </RegionProvider>
      </body>
    </html>
  );
}
