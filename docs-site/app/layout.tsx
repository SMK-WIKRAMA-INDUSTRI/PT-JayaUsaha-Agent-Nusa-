import './global.css';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

export const metadata: Metadata = {
  title: {
    template: '%s · Dokumentasi Agent Nusa',
    default: 'Dokumentasi Agent Nusa · Bank Nusa',
  },
  description:
    'Dokumentasi lengkap fitur pengguna, panduan developer, skema database, API, dan keputusan arsitektur (ADR) Agent Nusa.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" className={jakarta.variable} suppressHydrationWarning>
      <body className="flex min-h-screen flex-col">
        <RootProvider>{children}</RootProvider>
      </body>
    </html>
  );
}
