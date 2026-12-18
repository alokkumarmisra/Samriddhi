import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BatteryCharging,
  CalendarRange,
  CheckCircle2,
  Compass,
  Globe,
  RefreshCw,
  RotateCcw,
  Signal,
  Smartphone,
  Tablet,
  Terminal,
  Wifi,
} from 'lucide-react';
import { tmsApi } from '../../utils/apiClient';

interface MobileEmulatorStudioProps {
  onBackToWebsite: () => void;
  onOpenBookingApp: () => void;
}

type DeviceType = 'android' | 'iphone' | 'iphone_17_pro' | 'iphone_se' | 'tablet';
type EmulatorScreen = 'launcher' | 'home' | 'packages' | 'app';

const DEVICE_SPECS: Record<
  DeviceType,
  {
    shortTitle: string;
    label: string;
    platform: 'android' | 'ios';
    os: string;
    resolution: string;
    width: number;
    height: number;
    apiUrlHint: string;
  }
> = {
  android: {
    shortTitle: 'Android Phone',
    label: 'Android Pixel 8',
    platform: 'android',
    os: 'Android 14 · Chrome WebAPK / Capacitor',
    resolution: '412 × 915',
    width: 412,
    height: 915,
    apiUrlHint: 'http://10.0.2.2:3000',
  },
  iphone: {
    shortTitle: 'Apple iPhone',
    label: 'Apple iPhone 15 Pro',
    platform: 'ios',
    os: 'iOS 18 · Standalone PWA / Capacitor',
    resolution: '390 × 844',
    width: 390,
    height: 844,
    apiUrlHint: 'http://localhost:3000',
  },
  iphone_17_pro: {
    shortTitle: 'iPhone 17 Pro',
    label: 'Apple iPhone 17 Pro',
    platform: 'ios',
    os: 'iOS 20 · Standalone PWA / Capacitor',
    resolution: '393 × 878',
    width: 393,
    height: 878,
    apiUrlHint: 'http://localhost:3000',
  },
  iphone_se: {
    shortTitle: 'Compact iPhone',
    label: 'iPhone SE / Android S',
    platform: 'ios',
    os: 'iOS 18 / Android Compact View',
    resolution: '375 × 667',
    width: 375,
    height: 667,
    apiUrlHint: 'http://localhost:3000',
  },
  tablet: {
    shortTitle: 'iPad / Tablet',
    label: 'Apple iPad / Galaxy Tab',
    platform: 'ios',
    os: 'iPadOS / Android Tablet Layout',
    resolution: '768 × 1024',
    width: 768,
    height: 1024,
    apiUrlHint: 'http://localhost:3000',
  },
};

export const MobileEmulatorStudio: React.FC<MobileEmulatorStudioProps> = ({
  onBackToWebsite,
  onOpenBookingApp,
}) => {
  const [device, setDevice] = useState<DeviceType>('android');
  const [screen, setScreen] = useState<EmulatorScreen>('home');
  const [frameKey, setFrameKey] = useState(0);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [manifestName, setManifestName] = useState('Samriddhi Travels');
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState<number>(720);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => setStageWidth(el.clientWidth || 720);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/health').then((r) => (r.ok ? r.json() : Promise.reject(new Error('health failed')))),
      fetch('/manifest.webmanifest')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      tmsApi.getPublicBranding().catch(() => null),
    ])
      .then(([_health, manifest]) => {
        if (!active) return;
        setBackendStatus('connected');
        if (manifest && typeof manifest.name === 'string') {
          setManifestName(manifest.name);
        }
      })
      .catch(() => {
        if (!active) return;
        setBackendStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);

  const spec = DEVICE_SPECS[device];

  const iframeSrc =
    screen === 'home'
      ? '/?mobile_preview=1'
      : screen === 'packages'
      ? '/packages?mobile_preview=1'
      : '/app?mobile_preview=1';

  return (
    <div className="min-h-screen bg-[var(--st-canvas)] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 min-h-16 py-2.5 bg-[var(--st-canvas)]/95 backdrop-blur-md border-b border-amber-900/10 px-4 sm:px-6 flex items-center justify-between gap-3 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Samriddhi Travels"
            className="w-9 h-9 rounded-xl border border-amber-700/25 shrink-0"
          />
          <div className="leading-tight min-w-0">
            <h1 className="font-serif-display text-sm sm:text-lg font-bold text-[var(--st-secondary)] truncate">
              Android &amp; Apple Mobile Emulator
            </h1>
            <p className="text-[11px] font-medium text-amber-800/80 truncate">
              Interactive phone preview wired directly to live Samriddhi Travels backend API
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 text-[var(--st-teal-mid)] hover:bg-[var(--st-teal-mid)]/5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Website</span>
          </button>
          <button
            type="button"
            onClick={onOpenBookingApp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white transition-colors"
          >
            BOOK NOW!
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 lg:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Controls & Native Emulator Bridge */}
        <aside className="lg:col-span-5 space-y-5">
          {/* Device Selector */}
          <section className="bg-white rounded-2xl border border-amber-900/10 p-5 shadow-sm space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--st-primary)]">
              1. Choose Mobile Device
            </h2>
            <div className="grid grid-cols-2 gap-3">
              {(['android', 'iphone', 'iphone_17_pro', 'iphone_se', 'tablet'] as const).map((key) => {
                const item = DEVICE_SPECS[key];
                const active = device === key;
                const Icon = key === 'tablet' ? Tablet : Smartphone;
                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`emulator-device-${key}`}
                    onClick={() => setDevice(key)}
                    className={`text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? 'border-[var(--st-primary)] bg-amber-50/80 shadow-sm'
                        : 'border-amber-900/10 hover:border-amber-700/30 bg-[var(--st-canvas)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'text-[var(--st-primary)]' : 'text-[var(--st-teal-mid)]'
                        }`}
                      />
                      <span className="text-[10px] font-mono font-semibold text-slate-500">
                        {item.resolution}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-bold text-[var(--st-secondary)]">
                      {item.shortTitle}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">{item.label}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Screen / App Mode Launcher */}
          <section className="bg-white rounded-2xl border border-amber-900/10 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--st-primary)]">
                2. Test App Screens
              </h2>
              {screen !== 'launcher' && (
                <button
                  type="button"
                  onClick={() => setFrameKey((k) => k + 1)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--st-teal-mid)] hover:text-[var(--st-primary)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reload App
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="emulator-screen-launcher"
                onClick={() => setScreen('launcher')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  screen === 'launcher'
                    ? 'bg-[var(--st-secondary)] text-white border-[var(--st-secondary)]'
                    : 'bg-[var(--st-canvas)] text-[var(--st-secondary)] border-amber-900/10 hover:bg-amber-50'
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Home Screen Icon</span>
              </button>
              <button
                type="button"
                data-testid="emulator-screen-home"
                onClick={() => setScreen('home')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  screen === 'home'
                    ? 'bg-[var(--st-secondary)] text-white border-[var(--st-secondary)]'
                    : 'bg-[var(--st-canvas)] text-[var(--st-secondary)] border-amber-900/10 hover:bg-amber-50'
                }`}
              >
                <Globe className="w-4 h-4 shrink-0" />
                <span>Customer App</span>
              </button>
              <button
                type="button"
                data-testid="emulator-screen-packages"
                onClick={() => setScreen('packages')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  screen === 'packages'
                    ? 'bg-[var(--st-secondary)] text-white border-[var(--st-secondary)]'
                    : 'bg-[var(--st-canvas)] text-[var(--st-secondary)] border-amber-900/10 hover:bg-amber-50'
                }`}
              >
                <Compass className="w-4 h-4 shrink-0" />
                <span>Tour Packages</span>
              </button>
              <button
                type="button"
                data-testid="emulator-screen-app"
                onClick={() => setScreen('app')}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                  screen === 'app'
                    ? 'bg-[var(--st-secondary)] text-white border-[var(--st-secondary)]'
                    : 'bg-[var(--st-canvas)] text-[var(--st-secondary)] border-amber-900/10 hover:bg-amber-50'
                }`}
              >
                <CalendarRange className="w-4 h-4 shrink-0" />
                <span>Booking &amp; Driver App</span>
              </button>
            </div>
          </section>

          {/* Backend API & Native Emulator Info */}
          <section className="bg-white rounded-2xl border border-amber-900/10 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--st-primary)]">
                3. Live Backend &amp; Native Emulator
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  backendStatus === 'connected'
                    ? 'text-emerald-700'
                    : backendStatus === 'error'
                    ? 'text-red-600'
                    : 'text-slate-500'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {backendStatus === 'connected'
                  ? 'API Connected'
                  : backendStatus === 'error'
                  ? 'API Unreachable'
                  : 'Checking API...'}
              </span>
            </div>

            <div className="rounded-xl bg-[var(--st-sand)]/70 border border-amber-900/10 p-3 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Installed App Name:</span>
                <span className="font-semibold text-[var(--st-secondary)]">{manifestName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Target Profile:</span>
                <span className="font-semibold text-[var(--st-secondary)]">{spec.os}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Local Native API Host:</span>
                <span className="font-mono text-[11px] font-semibold text-[var(--st-secondary)]">
                  {spec.apiUrlHint}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950 text-slate-100 p-3.5 text-[11px] font-mono space-y-1.5 overflow-x-auto">
              <div className="flex items-center gap-1.5 text-amber-300 font-sans font-semibold text-xs mb-1">
                <Terminal className="w-3.5 h-3.5" />
                Run on Android Studio Emulator / Xcode Simulator
              </div>
              {device === 'android' ? (
                <>
                  <p className="text-slate-300">VITE_API_BASE_URL=http://10.0.2.2:3000 npm run build</p>
                  <p className="text-slate-300">npx cap sync android &amp;&amp; npx cap run android</p>
                </>
              ) : (
                <>
                  <p className="text-slate-300">VITE_API_BASE_URL=http://localhost:3000 npm run build</p>
                  <p className="text-slate-300">npx cap sync ios &amp;&amp; npx cap run ios</p>
                </>
              )}
            </div>
          </section>
        </aside>

        {/* Right: Interactive Apple & Android Device Frame (proportionally scaled to stage) */}
        <section ref={stageRef} className="lg:col-span-7 flex flex-col items-center justify-start w-full min-w-0">
          {(() => {
            const bezelWidth = spec.width + 20;
            const frameHeight = Math.min(spec.height, 860);
            const bezelHeight = frameHeight + 20;
            const scale = Math.min(1, Math.max(0.35, (stageWidth - 8) / bezelWidth));
            const isApple = spec.platform === 'ios';
            return (
              <div
                style={{
                  width: `${Math.round(bezelWidth * scale)}px`,
                  height: `${Math.round(bezelHeight * scale)}px`,
                }}
                className="relative overflow-hidden mx-auto"
              >
                <div
                  data-testid="emulator-device-frame"
                  className={`bg-slate-950 shadow-2xl border-[10px] border-slate-900 overflow-hidden flex flex-col ${
                    device === 'tablet' ? 'rounded-[28px]' : isApple ? 'rounded-[48px]' : 'rounded-[34px]'
                  }`}
                  style={{
                    position: scale < 1 ? 'absolute' : 'relative',
                    top: 0,
                    left: 0,
                    width: `${bezelWidth}px`,
                    height: `${bezelHeight}px`,
                    transform: scale < 1 ? `scale(${scale})` : undefined,
                    transformOrigin: 'top left',
                  }}
                >
                  {/* Device Status Bar */}
                  <div className="relative h-10 bg-[#082F3C] text-white px-5 flex items-center justify-between text-[11px] font-semibold shrink-0 select-none">
                    <span className="tabular-nums">{isApple ? '9:41' : '12:30'}</span>

                    {/* Notch / Dynamic Island + Camera (iPhone) */}
                    {device === 'iphone' || device === 'iphone_17_pro' ? (
                      <div
                        aria-hidden="true"
                        className="absolute left-1/2 -translate-x-1/2 top-2 w-24 h-5 rounded-full bg-[#0a0a0a] border border-slate-700 shadow-inner flex items-center justify-center gap-1"
                      >
                        {/* Camera lenses & sensors inside the Dynamic Island */}
                        <div className="flex items-center gap-0.5">
                          <div className="w-1.5 h-1.5 rounded-full bg-slate-900 border border-slate-600 shadow-sm" />
                          <div className="w-1.5 h-1.5 rounded-full bg-slate-900 border border-slate-600 shadow-sm" />
                          <div className="w-1 h-1 rounded-full bg-slate-800 border border-slate-600 shadow-xs" />
                        </div>
                      </div>
                    ) : device === 'android' ? (
                      <div
                        aria-hidden="true"
                        className="w-3.5 h-3.5 rounded-full bg-black border border-slate-800"
                      />
                    ) : null}

                    <div className="flex items-center gap-1.5">
                      <Signal className="w-3.5 h-3.5" />
                      <Wifi className="w-3.5 h-3.5" />
                      <BatteryCharging className="w-4 h-4 text-emerald-400" />
                    </div>
                  </div>

                  {/* Device Screen Viewport */}
                  <div className="flex-1 bg-[var(--st-canvas)] relative overflow-hidden">
                    {screen === 'launcher' ? (
                      <div className="h-full w-full bg-gradient-to-b from-[#082F3C] via-[#0F4C5C] to-[#06242E] p-6 flex flex-col justify-between text-white">
                        <div className="space-y-6 pt-4">
                          <div className="text-center space-y-1">
                            <p className="text-4xl font-light tracking-tight tabular-nums">
                              {isApple ? '9:41' : '12:30'}
                            </p>
                            <p className="text-xs text-teal-100/80">Samriddhi Mobile Home Screen</p>
                          </div>

                          <div className="grid grid-cols-4 gap-4 pt-4">
                            <button
                              type="button"
                              onClick={() => setScreen('home')}
                              className="flex flex-col items-center gap-1.5 group focus:outline-none"
                            >
                              <img
                                src={isApple ? '/apple-touch-icon.png' : '/pwa-maskable-512x512.png'}
                                alt="Samriddhi Travels App Icon"
                                className={`w-14 h-14 shadow-lg border border-white/20 group-hover:scale-105 transition-transform ${
                                  isApple ? 'rounded-[14px]' : 'rounded-full'
                                }`}
                              />
                              <span className="text-[11px] font-medium text-white">Samriddhi</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setScreen('packages')}
                              className="flex flex-col items-center gap-1.5 group focus:outline-none"
                            >
                              <div
                                className={`w-14 h-14 bg-amber-500/90 flex items-center justify-center shadow-lg border border-white/20 group-hover:scale-105 transition-transform ${
                                  isApple ? 'rounded-[14px]' : 'rounded-full'
                                }`}
                              >
                                <Compass className="w-7 h-7 text-white" />
                              </div>
                              <span className="text-[11px] font-medium text-white">Packages</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setScreen('app')}
                              className="flex flex-col items-center gap-1.5 group focus:outline-none"
                            >
                              <div
                                className={`w-14 h-14 bg-teal-600 flex items-center justify-center shadow-lg border border-white/20 group-hover:scale-105 transition-transform ${
                                  isApple ? 'rounded-[14px]' : 'rounded-full'
                                }`}
                              >
                                <CalendarRange className="w-7 h-7 text-white" />
                              </div>
                              <span className="text-[11px] font-medium text-white">Book App</span>
                            </button>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4 text-center space-y-2">
                          <p className="text-xs font-semibold">
                            Tap the Samriddhi icon above to launch in standalone mode
                          </p>
                          <button
                            type="button"
                            onClick={() => setScreen('home')}
                            className="w-full py-2 rounded-xl bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white text-xs font-bold transition-colors"
                          >
                            Launch App
                          </button>
                        </div>
                      </div>
                    ) : (
                      <iframe
                        key={`${device}-${screen}-${frameKey}`}
                        src={iframeSrc}
                        title={`Samriddhi Travels ${spec.label} Emulator`}
                        className="w-full h-full border-0 bg-[var(--st-canvas)]"
                      />
                    )}
                  </div>

                  {/* Device Home Indicator Bar */}
                  <div className="h-6 bg-slate-950 flex items-center justify-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setScreen('launcher')}
                      aria-label="Return to phone home screen"
                      title="Tap to return to phone home screen"
                      className="w-28 h-1 rounded-full bg-slate-500 hover:bg-white transition-colors"
                    />
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <button
              type="button"
              onClick={() => setScreen('launcher')}
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--st-teal-mid)] hover:text-[var(--st-primary)]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Phone Home Screen
            </button>
            <span>·</span>
            <span>
              {spec.label} ({spec.resolution})
            </span>
          </div>
        </section>
      </main>
    </div>
  );
};
