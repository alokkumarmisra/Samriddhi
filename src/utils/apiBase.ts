export function isNativeMobileRuntime(runtime?: {
  protocol?: string;
  isCapacitorNative?: boolean;
}): boolean {
  const protocol =
    runtime?.protocol ?? (typeof window !== 'undefined' ? window.location?.protocol : '');
  const isCapNative =
    runtime?.isCapacitorNative ??
    (typeof window !== 'undefined'
      ? Boolean(
          (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
            ?.isNativePlatform?.()
        )
      : false);
  if (isCapNative) return true;
  return protocol === 'capacitor:' || protocol === 'ionic:' || protocol === 'file:';
}

export function resolveApiUrl(path: string, configuredBaseUrl?: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = (configuredBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base) {
    return normalizedPath;
  }
  return `${base}${normalizedPath}`;
}

export function isAllowedMobileCorsOrigin(origin: string | undefined, extraOrigins?: string): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  const staticAllowed = [
    'capacitor://localhost',
    'ionic://localhost',
    'http://localhost',
    'https://localhost',
  ];
  if (staticAllowed.includes(normalized)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(normalized)) {
    return true;
  }
  if (/^https:\/\/([a-z0-9-]+\.)?samriddhitravels\.in$/i.test(normalized)) {
    return true;
  }
  if (extraOrigins) {
    const extras = extraOrigins
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (extras.includes(normalized)) return true;
  }
  return false;
}
