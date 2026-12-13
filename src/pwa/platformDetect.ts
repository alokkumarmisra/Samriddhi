export type MobilePlatform = 'ios' | 'android' | 'desktop';

export function detectMobilePlatform(userAgent: string, maxTouchPoints = 0): MobilePlatform {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }
  // iPadOS 13+ reports Macintosh in userAgent with touch points > 1
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return 'ios';
  }
  if (/android/.test(ua)) {
    return 'android';
  }
  return 'desktop';
}

export function isInAppBrowser(userAgent: string): boolean {
  const ua = (userAgent || '').toLowerCase();
  return /(fbav|fban|instagram|whatsapp|line\/|micromessenger|wv\)|; wv|gsa\/|twitter|snapchat)/.test(
    ua
  );
}

export function isStandaloneDisplayMode(
  matchStandalone: boolean,
  navigatorStandalone?: boolean
): boolean {
  return Boolean(matchStandalone || navigatorStandalone === true);
}

export function shouldShowInstallEntry(options: {
  isInstalled: boolean;
  hasNativePrompt: boolean;
  platform: MobilePlatform;
}): boolean {
  if (options.isInstalled) return false;
  if (options.hasNativePrompt) return true;
  return options.platform === 'ios' || options.platform === 'android';
}
