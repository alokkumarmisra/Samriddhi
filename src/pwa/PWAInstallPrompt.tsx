import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from './usePWAInstall';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
  isEmbedded: boolean;
  isInApp: boolean;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  open,
  onClose,
  isIOS,
  isAndroid,
  isEmbedded,
  isInApp,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.href : 'https://samriddhitravels.in';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored on restricted webviews
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
    >
      <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
        <div className="bg-[var(--st-secondary)] px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Samriddhi Travels App Icon"
              className="w-10 h-10 rounded-xl border border-amber-300/40 shrink-0"
            />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Android &amp; iPhone App
              </p>
              <h3 id="pwa-install-guide-title" className="font-serif-display text-base font-bold">
                Install Samriddhi Travels
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-sm text-slate-700 dark:text-slate-300">
          {(isEmbedded || isInApp) && (
            <div className="rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                Open Directly in Chrome or Safari to Install
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                {isEmbedded
                  ? 'Phone browsers block app installation inside preview frames. Open the standalone app link in Chrome (Android) or Safari (iPhone) to install.'
                  : 'In-app browsers (WhatsApp, Gmail, Instagram) cannot install home-screen apps. Open this link in Chrome or Safari first.'}
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--st-primary)] text-white text-xs font-semibold hover:bg-[var(--st-primary-hover)] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Standalone
                </a>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-amber-700/30 bg-white dark:bg-slate-800 text-xs font-semibold text-amber-950 dark:text-amber-200"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          )}

          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            This installs directly onto your phone&apos;s home screen (no Play Store or APK download needed) and runs standalone using the live Samriddhi Travels backend API.
          </p>

          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isIOS
                ? 'border-[var(--st-primary)] bg-amber-50/70 dark:bg-amber-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
            }`}
          >
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--st-secondary)] dark:text-white">
              iPhone / iPad (Safari)
            </p>
            <ol className="space-y-1.5 text-xs">
              <li className="flex items-center gap-2">
                <Share className="w-4 h-4 text-[var(--st-primary)] shrink-0" />
                <span>
                  1. Open in <strong>Safari</strong> and tap the <strong>Share</strong> icon at the bottom.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <PlusSquare className="w-4 h-4 text-[var(--st-primary)] shrink-0" />
                <span>
                  2. Tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </span>
              </li>
            </ol>
          </div>

          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              isAndroid
                ? 'border-[var(--st-primary)] bg-amber-50/70 dark:bg-amber-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
            }`}
          >
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--st-secondary)] dark:text-white">
              Android (Google Chrome)
            </p>
            <ol className="space-y-1.5 text-xs">
              <li className="flex items-center gap-2">
                <MoreVertical className="w-4 h-4 text-[var(--st-primary)] shrink-0" />
                <span>
                  1. Open the public Shared App URL in <strong>Chrome</strong> and tap the <strong>⋮ Menu</strong>.
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[var(--st-primary)] shrink-0" />
                <span>
                  2. Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                </span>
              </li>
            </ol>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <a
              href="/emulator"
              onClick={onClose}
              data-testid="open-emulator-link"
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[var(--st-teal-mid)]/30 text-[var(--st-teal-mid)] dark:text-slate-200 hover:bg-[var(--st-teal-mid)]/5 text-xs font-semibold transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5 text-[var(--st-primary)]" />
              Test in Phone Emulator
            </a>
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white text-sm font-semibold transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

interface PWAInstallButtonProps {
  variant?: 'header' | 'compact' | 'drawer';
  hideOnMobile?: boolean;
  className?: string;
  onActionComplete?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  hideOnMobile = false,
  className = '',
  onActionComplete,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, isInApp, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      onActionComplete?.();
      return;
    }
    setShowGuide(true);
  };

  const displayClass =
    variant === 'drawer' ? 'flex' : hideOnMobile ? 'hidden sm:inline-flex' : 'inline-flex';

  const buttonClasses =
    variant === 'drawer'
      ? `${displayClass} w-full py-2.5 px-4 text-sm font-semibold rounded-lg border border-[var(--st-teal-mid)]/30 bg-[var(--st-teal-mid)]/5 text-[var(--st-teal-mid)] items-center justify-center gap-2`
      : variant === 'compact'
      ? `${displayClass} items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)] dark:border-slate-700 dark:text-slate-200 hover:bg-[var(--st-teal-mid)]/5 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0`
      : `${displayClass} items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/30 text-[var(--st-teal-mid)] dark:border-slate-700 dark:text-slate-200 hover:bg-[var(--st-teal-mid)]/5 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0`;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-btn"
        aria-label="Install Samriddhi Travels mobile app"
        className={`${buttonClasses} ${className}`.trim()}
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 text-[var(--st-primary)] shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-[var(--st-primary)] shrink-0" />
        )}
        <span>{isInstallable ? 'Install App' : isIOS ? 'Get iPhone App' : 'Mobile App'}</span>
      </button>

      <InstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isEmbedded={isEmbedded}
        isInApp={isInApp}
      />
    </>
  );
};

export const MobileInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, isInApp, install } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('st_pwa_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  const isMobilePreview =
    typeof window !== 'undefined' && window.location.search.includes('mobile_preview=1');

  if (isInstalled || dismissed || isMobilePreview) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('st_pwa_banner_dismissed', '1');
    } catch {
      // ignore
    }
  };

  const handleInstall = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div
        data-testid="mobile-install-banner"
        className="md:hidden fixed bottom-[72px] inset-x-3 z-30 rounded-xl bg-[var(--st-secondary)] text-white shadow-xl border border-amber-300/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Samriddhi Travels"
            className="w-9 h-9 rounded-lg border border-amber-300/30 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">Install Samriddhi App</p>
            <p className="text-[11px] text-teal-100/85 truncate">
              {isIOS ? 'Add to iPhone Home Screen' : 'Android & iOS · Fast Live App'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleInstall}
            data-testid="mobile-install-banner-btn"
            className="px-3 py-1.5 rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white text-xs font-bold whitespace-nowrap shadow-sm"
          >
            {isInstallable ? 'Install' : 'Get App'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install banner"
            className="p-1.5 rounded-lg text-teal-200 hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <InstallGuideModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
        isEmbedded={isEmbedded}
        isInApp={isInApp}
      />
    </>
  );
};
