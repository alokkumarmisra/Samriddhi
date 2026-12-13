import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  CalendarClock,
  CalendarRange,
  Car,
  CreditCard,
  FileSpreadsheet,
  Globe,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Moon,
  Palette,
  Plus,
  Receipt,
  Scale,
  Settings,
  Smartphone,
  Sun,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import type { AgencySettings, AuthUser, NavSection, NotificationItem } from '../../types/tms';
import { ROLE_LABELS, ROLE_NAV_ACCESS } from '../../types/tms';
import { PWAInstallButton } from '../../pwa/PWAInstallPrompt';

interface AppShellProps {
  user: AuthUser;
  settings: AgencySettings;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  notifications: NotificationItem[];
  onQuickNewBooking?: () => void;
  onOpenExcelImport?: () => void;
  onBackToWebsite?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'bookings', label: 'Booking Info', icon: CalendarRange },
  { id: 'advance_bookings', label: 'Advance Bookings', icon: CalendarClock },
  { id: 'balance_sheet', label: 'Balance Sheet', icon: Scale },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'vehicles', label: 'Vehicles', icon: Car },
  { id: 'drivers', label: 'Drivers', icon: UserCheck },
  { id: 'trips', label: 'Trips & Routes', icon: Map },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'accounts', label: 'Accounts', icon: CreditCard },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'driver_mode', label: 'Driver Mode', icon: Smartphone },
  { id: 'website_admin', label: 'Website & Theme', icon: Palette },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'archive_management', label: 'Archive Management', icon: Archive },
];

export const AppShell: React.FC<AppShellProps> = ({
  user,
  settings,
  activeSection,
  onSelectSection,
  darkMode,
  onToggleDark,
  notifications,
  onQuickNewBooking,
  onOpenExcelImport,
  onBackToWebsite,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const allowedSections = ROLE_NAV_ACCESS[user.role] || ['dashboard'];
  const visibleNav = NAV_ITEMS.filter((item) => allowedSections.includes(item.id));
  const currentNav = NAV_ITEMS.find((n) => n.id === activeSection);
  const criticalCount = notifications.filter((n) => n.severity === 'critical' || n.severity === 'warning').length;

  const canQuickBook =
    user.role === 'owner' || user.role === 'admin' || user.role === 'booking_manager';
  const canImportExcel =
    user.role === 'owner' || user.role === 'admin' || user.role === 'accountant';

  const mobileBottomNav = visibleNav.slice(0, 5);

  return (
    <div className="samriddhi-tms-app min-h-screen bg-[var(--st-canvas)] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar (Dynamic deep sidebar matching samriddhitravels.in footer & banners) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-teal-900/80 dark:border-slate-800 bg-[var(--st-sidebar)] dark:bg-slate-900 text-teal-100 z-30 no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-teal-800/70 dark:border-slate-800">
          {settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt={settings.agency_name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-cover border border-amber-300/30 shrink-0"
            />
          ) : null}
          <div className="min-w-0 leading-tight">
            <span className="block font-serif-display font-bold text-base text-white truncate">
              {settings.agency_name}
            </span>
            <span className="block text-[10px] font-medium text-amber-300 truncate">
              samriddhitravels.in
            </span>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--st-primary)] text-white shadow-sm dark:bg-slate-800 dark:text-amber-400'
                    : 'text-teal-100/80 dark:text-slate-400 hover:bg-white/10 dark:hover:bg-slate-800/60 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-teal-800/70 dark:border-slate-800 space-y-3 bg-[var(--st-sidebar-deep)] dark:bg-slate-900">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {user.full_name}
            </p>
            <p className="text-[11px] text-amber-300/90 dark:text-slate-400 truncate">
              {ROLE_LABELS[user.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-teal-700/70 dark:border-slate-700 text-teal-100 dark:text-slate-300 hover:bg-white/10 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-[var(--st-sidebar)] dark:bg-slate-900 text-teal-100 h-full flex flex-col border-r border-teal-900 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-teal-800/70 dark:border-slate-800">
              <span className="font-serif-display font-bold text-base text-white truncate">{settings.agency_name}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-teal-200 hover:bg-white/10 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-[var(--st-primary)] text-white dark:bg-slate-800 dark:text-amber-400'
                        : 'text-teal-100/80 dark:text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-teal-800/70 dark:border-slate-800 bg-[var(--st-sidebar-deep)] dark:bg-slate-900 space-y-2.5">
              <div>
                <p className="text-xs font-semibold text-white truncate">{user.full_name}</p>
                <p className="text-[11px] text-amber-300 dark:text-slate-400">
                  {ROLE_LABELS[user.role]}
                </p>
              </div>
              <PWAInstallButton
                variant="drawer"
                onActionComplete={() => setMobileMenuOpen(false)}
                className="!border-teal-700/70 !text-teal-100 !bg-white/5"
              />
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2 text-xs font-medium rounded-lg border border-teal-700/70 dark:border-slate-700 text-teal-100 hover:bg-white/10"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb Left — Actions Right */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-[var(--st-canvas)]/95 dark:bg-slate-900/95 backdrop-blur border-b border-amber-900/10 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex-1 flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-[var(--st-secondary)] dark:text-slate-300 hover:bg-[var(--st-sand)] dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden xl:inline font-medium text-[var(--st-primary)] dark:text-amber-400 whitespace-nowrap">
                {settings.agency_name}
              </span>
              <span className="hidden xl:inline text-amber-900/25 dark:text-slate-700">/</span>
              <h1 className="font-serif-display font-bold text-base sm:text-lg text-[var(--st-secondary)] dark:text-white truncate">
                {currentNav?.label || 'Workspace'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative">
            <PWAInstallButton variant="compact" hideOnMobile className="hidden xl:inline-flex" />
            {onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 dark:border-slate-700 text-[var(--st-teal-mid)] dark:text-slate-200 hover:bg-[var(--st-teal-mid)]/5 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--st-primary)]" />
                <span>Website</span>
              </button>
            )}
            {onQuickNewBooking && (
              <button
                type="button"
                onClick={onQuickNewBooking}
                className="flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-bold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white shadow-sm transition-colors whitespace-nowrap shrink-0 uppercase tracking-wide"
              >
                <span>BOOK NOW</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label={`Notifications (${criticalCount} alerts)`}
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {criticalCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                  {criticalCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {canImportExcel && onOpenExcelImport && (
              <button
                type="button"
                onClick={onOpenExcelImport}
                aria-label="Import 3-sheet Excel workbook"
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Excel Sync</span>
              </button>
            )}

            {canQuickBook && onQuickNewBooking && (
              <button
                type="button"
                onClick={onQuickNewBooking}
                className="hidden md:flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--st-secondary)] dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-[var(--st-teal-mid)] dark:hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Booking</span>
              </button>
            )}

            {/* Notification Popover */}
            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-xl shadow-lg p-4 z-40">
                <div className="flex items-center justify-between pb-3 border-b border-amber-900/10 dark:border-slate-800">
                  <h2 className="font-serif-display text-sm font-bold text-[var(--st-secondary)] dark:text-white">
                    Alerts &amp; Reminders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="divide-y divide-amber-900/10 dark:divide-slate-800 max-h-80 overflow-y-auto mt-1">
                  {notifications.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      All compliance documents and payments are up to date.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="py-2.5 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--st-secondary)] dark:text-slate-100">
                            {n.title}
                          </span>
                          <span
                            className={`font-medium ${
                              n.severity === 'critical'
                                ? 'text-red-600 dark:text-red-400'
                                : n.severity === 'warning'
                                ? 'text-[var(--st-primary)] dark:text-amber-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {n.severity === 'critical' ? 'Overdue' : n.severity === 'warning' ? 'Action Soon' : 'Info'}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Footer */}
        <footer
          aria-label="Mobile quick navigation footer"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 no-print flex flex-col justify-center items-center bg-[var(--st-canvas)]/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-amber-900/15 dark:border-slate-800 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <nav
            aria-label="Mobile quick navigation"
            className="w-full flex items-center justify-center gap-1"
          >
            {mobileBottomNav.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectSection(item.id)}
                  className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                    active
                      ? 'text-[var(--st-primary)] font-semibold bg-amber-500/10 dark:bg-slate-800 dark:text-amber-400'
                      : 'text-[var(--st-secondary)]/75 dark:text-slate-400 hover:text-[var(--st-secondary)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-[68px]">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </footer>
      </div>
    </div>
  );
};
