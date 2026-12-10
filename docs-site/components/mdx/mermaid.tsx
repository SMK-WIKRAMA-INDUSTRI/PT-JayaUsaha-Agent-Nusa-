'use client';

import { use, useId, useSyncExternalStore } from 'react';

// Merender diagram Mermaid di browser dan mengikuti tema terang/gelap Fumadocs.
// Pemakaian di MDX: <Mermaid chart={`flowchart TD\n  A --> B`} />
export function Mermaid({ chart }: { chart: string }) {
  // `false` di server dan saat hidrasi, supaya Mermaid hanya berjalan di browser.
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!isClient) {
    return <div className="my-6 h-40 animate-pulse rounded-xl bg-fd-muted" aria-hidden="true" />;
  }
  return <MermaidContent chart={chart} />;
}

const cache = new Map<string, Promise<unknown>>();

function cachePromise<T>(key: string, setPromise: () => Promise<T>): Promise<T> {
  const cached = cache.get(key);
  if (cached) return cached as Promise<T>;
  const promise = setPromise();
  cache.set(key, promise);
  return promise;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['class'] });
  return () => observer.disconnect();
}

function MermaidContent({ chart }: { chart: string }) {
  const id = useId().replace(/:/g, '');
  const theme = useSyncExternalStore<'dark' | 'default'>(
    subscribeTheme,
    () => (document.documentElement.classList.contains('dark') ? 'dark' : 'default'),
    () => 'default',
  );
  const { default: mermaid } = use(cachePromise('mermaid', () => import('mermaid')));

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    fontFamily: 'inherit',
    theme,
  });

  const { svg, bindFunctions } = use(
    cachePromise(`${chart}-${theme}`, () => mermaid.render(`mermaid-${id}`, chart.replaceAll('\\n', '\n'))),
  );

  return (
    <div
      className="not-prose my-6 flex justify-center overflow-x-auto rounded-xl border bg-fd-card p-4 [&_svg]:h-auto [&_svg]:max-w-full"
      ref={(container) => {
        if (container) bindFunctions?.(container);
      }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
