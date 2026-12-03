import {
  darkenHex,
  lightenHex,
  sanitizeHexColor,
  DEFAULT_WEBSITE_THEME,
  type WebsiteThemeConfig,
} from './websiteCatalog';

export function applyWebsiteThemeToDocument(theme: WebsiteThemeConfig) {
  if (typeof document === 'undefined') return;
  const primary = sanitizeHexColor(theme.primaryColor, DEFAULT_WEBSITE_THEME.primaryColor);
  const secondary = sanitizeHexColor(theme.secondaryColor, DEFAULT_WEBSITE_THEME.secondaryColor);
  const accentTeal = sanitizeHexColor(theme.accentTealColor, DEFAULT_WEBSITE_THEME.accentTealColor);
  const sidebar = sanitizeHexColor(theme.sidebarColor, DEFAULT_WEBSITE_THEME.sidebarColor);
  const canvas = sanitizeHexColor(theme.canvasColor, DEFAULT_WEBSITE_THEME.canvasColor);
  const sand = sanitizeHexColor(theme.sandColor, DEFAULT_WEBSITE_THEME.sandColor);

  const root = document.documentElement;
  root.style.setProperty('--st-primary', primary);
  root.style.setProperty('--st-primary-hover', darkenHex(primary, 0.16));
  root.style.setProperty('--st-primary-light', lightenHex(primary, 0.12));
  root.style.setProperty('--st-secondary', secondary);
  root.style.setProperty('--st-teal-mid', accentTeal);
  root.style.setProperty('--st-sidebar', sidebar);
  root.style.setProperty('--st-sidebar-deep', darkenHex(sidebar, 0.22));
  root.style.setProperty('--st-canvas', canvas);
  root.style.setProperty('--st-sand', sand);
}
