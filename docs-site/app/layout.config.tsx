import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

// Alamat aplikasi utama. NEXT_PUBLIC_APP_URL menimpa nilai bawaan; tanpa itu, build
// produksi mengarah ke domain Vercel resmi dan mode dev ke aplikasi lokal di port 3000.
const PRODUCTION_APP_URL = 'https://agent-nusa.vercel.app';
const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.NODE_ENV === 'production' ? PRODUCTION_APP_URL : 'http://localhost:3000')
).replace(/\/+$/, '');

export const baseOptions: BaseLayoutProps = {
  nav: {
    title: (
      <span className="inline-flex items-center gap-2.5 font-extrabold tracking-tight">
        <span
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg shadow-sm"
          style={{
            background: 'linear-gradient(145deg, #62C3E8, #02579B)',
          }}
          aria-hidden="true"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 9.5 12 4l9 5.5" />
            <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
            <path d="M3 20h18" />
          </svg>
        </span>
        <span>Agent Nusa</span>
        <span className="rounded-full bg-fd-accent px-2 py-0.5 text-xs font-semibold text-fd-accent-foreground">
          Docs
        </span>
      </span>
    ),
    url: '/docs',
  },
  links: [
    {
      text: 'Kembali ke Website',
      url: APP_URL,
      external: false,
    },
    {
      text: 'Coba Chatbot',
      url: `${APP_URL}/chat`,
      external: false,
    },
  ],
};
