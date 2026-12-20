export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (!path || path === '/' || path === '') {
      return '/';
    }

    let extracted = path;
    const schemeIdx = extracted.indexOf('://');
    if (schemeIdx !== -1) {
      extracted = extracted.slice(schemeIdx + 3);
    }

    const normalized = extracted.startsWith('/') ? extracted : `/${extracted}`;
    const pathname = normalized.split('?')[0].split('#')[0];

    if (pathname === '/' || pathname === '') {
      return '/';
    }

    if (pathname === '/oauth2callback' || pathname.startsWith('/oauth2callback/')) {
      const query = normalized.includes('?') ? normalized.slice(normalized.indexOf('?')) : '';
      return `/settings/credentials${query}`;
    }

    const knownPrefixes = [
      '/dashboard',
      '/(tabs)',
      '/builder',
      '/history',
      '/settings',
    ];

    const isKnown = knownPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

    if (isKnown) {
      return normalized;
    }

    return '/';
  } catch {
    return '/';
  }
}
