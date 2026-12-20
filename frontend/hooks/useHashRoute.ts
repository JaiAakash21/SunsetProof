import { useEffect, useState } from 'react';

export interface ParsedRoute {
  raw: string;
  path: string;
  query: URLSearchParams;
  segments: string[];
}

function parseHash(): ParsedRoute {
  const hash = window.location.hash || '#/';
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  const [pathPart, queryPart] = cleaned.split('?');
  const path = pathPart && pathPart.startsWith('/') ? pathPart : '/';
  const segments = path.split('/').filter(Boolean);
  return {
    raw: hash,
    path,
    query: new URLSearchParams(queryPart || ''),
    segments,
  };
}

export function useHashRoute(): ParsedRoute {
  const [route, setRoute] = useState<ParsedRoute>(() => parseHash());

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return route;
}

export function navigateHash(hashPath: string): void {
  const normalized = hashPath.startsWith('#') ? hashPath : `#${hashPath}`;
  if (window.location.hash === normalized) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = normalized;
}
