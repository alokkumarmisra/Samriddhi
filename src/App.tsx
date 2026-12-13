import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AuthUser,
  Booking,
  Customer,
  NavSection,
  NotificationItem,
} from './types/tms';
import { ROLE_NAV_ACCESS } from './types/tms';
import { setAuthToken, tmsApi } from './utils/apiClient';
import type { WorkspacePayload } from './utils/apiClient';
import { getExpiryStatus } from './utils/calculations';
import { formatINDate, formatINR } from './utils/formatters';
import { applyWebsiteThemeToDocument } from './utils/themeDom';
import { DEFAULT_WEBSITE_CONFIG, type WebsiteConfig } from './utils/websiteCatalog';
import { AuthScreen } from './components/auth/AuthScreen';
import { AppShell } from './components/layout/AppShell';
import { SamriddhiWebsite } from './components/website/SamriddhiWebsite';
import { DashboardView } from './components/dashboard/DashboardView';
import { BookingsView } from './components/bookings/BookingsView';
import { AdvanceBookingsView } from './components/bookings/AdvanceBookingsView';
import { BalanceSheetView } from './components/accounts/BalanceSheetView';
import { ExcelWorkbookImportModal } from './components/workbook/ExcelWorkbookImportModal';
import { CustomersView } from './components/customers/CustomersView';
import { VehiclesView } from './components/fleet/VehiclesView';
import { DriversView } from './components/fleet/DriversView';
import { TripsRoutesView } from './components/trips/TripsRoutesView';
import { ExpensesView } from './components/expenses/ExpensesView';
import { AccountsView } from './components/accounts/AccountsView';
import { ReportsView } from './components/reports/ReportsView';
import { DriverModeView } from './components/driver/DriverModeView';
import { SettingsView } from './components/settings/SettingsView';
import { WebsiteAdminPanel } from './components/admin/WebsiteAdminPanel';
import { DocumentModal } from './components/documents/DocumentModal';
import { MobileEmulatorStudio } from './components/emulator/MobileEmulatorStudio';
import { OfflineIndicator } from './pwa/OfflineIndicator';
import { ArchiveManagementView } from './components/archive/ArchiveManagementView';

function resolveAppModeFromUrl(): 'website' | 'app' | 'emulator' {
  const params = new URLSearchParams(window.location.search);
  if (params.has('emulator') || window.location.pathname.startsWith('/emulator')) {
    return 'emulator';
  }
  if (params.has('autostart') || window.location.pathname.startsWith('/app')) {
    return 'app';
  }
  return 'website';
}

export default function App() {
  const [appMode, setAppMode] = useState<'website' | 'app' | 'emulator'>(resolveAppModeFromUrl);
  const [darkMode, setDarkMode] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [websiteConfig, setWebsiteConfig] = useState<WebsiteConfig>(DEFAULT_WEBSITE_CONFIG);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');

  // Cross-module quick-action states
  const [autoOpenBooking, setAutoOpenBooking] = useState(false);
  const [prefillCustomer, setPrefillCustomer] = useState<Customer | null>(null);
  const [autoOpenCustomer, setAutoOpenCustomer] = useState(false);
  const [autoOpenExpense, setAutoOpenExpense] = useState(false);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [activeDocument, setActiveDocument] = useState<{
    booking: Booking;
    type: 'quotation' | 'invoice';
  } | null>(null);

  useEffect(() => {
    tmsApi
      .getPublicWebsiteConfig()
      .then((res) => setWebsiteConfig(res.config))
      .catch(() => {});
  }, []);

  useEffect(() => {
    applyWebsiteThemeToDocument(websiteConfig.theme);
  }, [websiteConfig.theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', appMode === 'app' && darkMode);
  }, [darkMode, appMode]);

  useEffect(() => {
    const onPopState = () => {
      setAppMode(resolveAppModeFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openBookingApp = useCallback(() => {
    setAppMode('app');
    if (!window.location.pathname.startsWith('/app')) {
      window.history.pushState({}, '', '/app');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openEmulator = useCallback(() => {
    setAppMode('emulator');
    if (!window.location.pathname.startsWith('/emulator')) {
      window.history.pushState({}, '', '/emulator');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const backToWebsite = useCallback(() => {
    setAppMode('website');
    window.history.pushState({}, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    try {
      const data = await tmsApi.getWorkspace();
      setWorkspace(data);
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  const handleAuthenticated = useCallback(
    async (token: string, authedUser: AuthUser) => {
      setAuthToken(token);
      setUser(authedUser);
      const allowed = ROLE_NAV_ACCESS[authedUser.role] || ['dashboard'];
      setActiveSection(allowed[0]);
      await loadWorkspace();
    },
    [loadWorkspace]
  );

  // Support ?autostart=1 (or ?autostart=driver) for automated verification
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart');
    if (autostart && !user) {
      const role = autostart === 'driver' ? 'driver' : 'owner';
      tmsApi
        .previewSession(role)
        .then((res) => handleAuthenticated(res.token, res.user))
        .catch(() => {});
    }
  }, [user, handleAuthenticated]);

  const handleLogout = async () => {
    try {
      await tmsApi.logout();
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setWorkspace(null);
  };

  // Real-time Notifications derived from database expiry dates & pending dues
  const notifications = useMemo<NotificationItem[]>(() => {
    if (!workspace) return [];
    const list: NotificationItem[] = [];

    for (const v of workspace.vehicles) {
      const checks: Array<[string, string]> = [
        ['Insurance', v.insurance_expiry],
        ['Permit', v.permit_expiry],
        ['Fitness', v.fitness_expiry],
        ['PUC', v.puc_expiry],
      ];
      for (const [docLabel, date] of checks) {
        const st = getExpiryStatus(date);
        if (st.status === 'expired' || st.status === 'expiring_soon') {
          list.push({
            id: `exp-${v.id}-${docLabel}`,
            title: `${v.registration_number} · ${docLabel}`,
            message:
              st.status === 'expired'
                ? `${docLabel} expired on ${formatINDate(date)} (${v.vehicle_name})`
                : `${docLabel} expires in ${st.daysRemaining} day(s) on ${formatINDate(date)}`,
            severity: st.status === 'expired' ? 'critical' : 'warning',
            category: 'expiry',
            created_at: date,
          });
        }
      }
    }

    for (const d of workspace.drivers) {
      const st = getExpiryStatus(d.licence_expiry);
      if (st.status === 'expired' || st.status === 'expiring_soon') {
        list.push({
          id: `lic-${d.id}`,
          title: `Driver Licence · ${d.full_name}`,
          message:
            st.status === 'expired'
              ? `Driving licence expired on ${formatINDate(d.licence_expiry)}`
              : `Driving licence expires in ${st.daysRemaining} day(s) (${formatINDate(d.licence_expiry)})`,
          severity: st.status === 'expired' ? 'critical' : 'warning',
          category: 'expiry',
          created_at: d.licence_expiry,
        });
      }
    }

    for (const b of workspace.bookings) {
      if (b.remaining_balance > 0 && b.status !== 'Cancelled' && b.status !== 'Enquiry' && b.status !== 'Quotation Sent') {
        list.push({
          id: `pay-${b.id}`,
          title: `Pending Balance · ${b.booking_number}`,
          message: `${b.customer_name} has ${formatINR(b.remaining_balance)} outstanding.`,
          severity: 'info',
          category: 'payment',
          created_at: b.journey_start_date,
        });
      }
    }

    return list;
  }, [workspace]);

  if (appMode === 'emulator') {
    return (
      <>
        <MobileEmulatorStudio
          onBackToWebsite={backToWebsite}
          onOpenBookingApp={openBookingApp}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (appMode === 'website') {
    return (
      <>
        <SamriddhiWebsite
          websiteConfig={websiteConfig}
          onOpenBookingApp={openBookingApp}
          onOpenEmulator={openEmulator}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onAuthenticated={handleAuthenticated}
          onBackToWebsite={backToWebsite}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!workspace) {
    return (
      <div className="min-h-screen bg-[var(--st-canvas)] dark:bg-slate-950 flex items-center justify-center text-sm font-medium text-[var(--st-secondary)] dark:text-slate-400">
        {loadingWorkspace ? 'Loading agency workspace from database...' : 'Preparing workspace...'}
      </div>
    );
  }

  const allowedSections = ROLE_NAV_ACCESS[user.role] || ['dashboard'];
  const effectiveSection: NavSection = allowedSections.includes(activeSection)
    ? activeSection
    : allowedSections[0];

  const handleQuickAction = (action: 'booking' | 'customer' | 'expense' | 'trip' | 'quotation') => {
    if (action === 'booking') {
      setPrefillCustomer(null);
      setAutoOpenBooking(true);
      setActiveSection('bookings');
    } else if (action === 'customer') {
      setAutoOpenCustomer(true);
      setActiveSection('customers');
    } else if (action === 'expense') {
      setAutoOpenExpense(true);
      setActiveSection('expenses');
    } else if (action === 'trip') {
      setActiveSection('trips');
    } else if (action === 'quotation' && workspace.bookings[0]) {
      setActiveDocument({ booking: workspace.bookings[0], type: 'quotation' });
    }
  };

  return (
    <AppShell
      user={user}
      settings={workspace.settings}
      activeSection={effectiveSection}
      onSelectSection={setActiveSection}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode((d) => !d)}
      notifications={notifications}
      onQuickNewBooking={() => handleQuickAction('booking')}
      onOpenExcelImport={() => setExcelImportOpen(true)}
      onBackToWebsite={backToWebsite}
      onLogout={handleLogout}
    >
      {effectiveSection === 'dashboard' && (
        <DashboardView
          bookings={workspace.bookings}
          trips={workspace.trips}
          vehicles={workspace.vehicles}
          drivers={workspace.drivers}
          expenses={workspace.expenses}
          driverPayments={workspace.driver_payments}
          notifications={notifications}
          onNavigate={setActiveSection}
          onQuickAction={handleQuickAction}
        />
      )}

      {effectiveSection === 'bookings' && (
        <BookingsView
          agency={workspace.settings}
          bookings={workspace.bookings}
          customers={workspace.customers}
          vehicles={workspace.vehicles}
          drivers={workspace.drivers}
          prefillCustomer={prefillCustomer}
          autoOpenModal={autoOpenBooking}
          onConsumeAutoOpen={() => setAutoOpenBooking(false)}
          onRefresh={loadWorkspace}
          onOpenDocument={(booking, type) => setActiveDocument({ booking, type })}
          onConvertedToTrip={() => setActiveSection('trips')}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'advance_bookings' && (
        <AdvanceBookingsView
          advanceBookings={workspace.advance_bookings || []}
          onRefresh={loadWorkspace}
          onOpenExcelImport={() => setExcelImportOpen(true)}
          onConvertedToBooking={() => setActiveSection('bookings')}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'balance_sheet' && (
        <BalanceSheetView
          entries={workspace.balance_sheet_entries || []}
          onRefresh={loadWorkspace}
          onOpenExcelImport={() => setExcelImportOpen(true)}
        />
      )}

      {effectiveSection === 'customers' && (
        <CustomersView
          customers={workspace.customers}
          bookings={workspace.bookings}
          customerPayments={workspace.customer_payments}
          autoOpenModal={autoOpenCustomer}
          onConsumeAutoOpen={() => setAutoOpenCustomer(false)}
          onRefresh={loadWorkspace}
          onRepeatBooking={(customer) => {
            setPrefillCustomer(customer);
            setAutoOpenBooking(true);
            setActiveSection('bookings');
          }}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'vehicles' && (
        <VehiclesView
          vehicles={workspace.vehicles}
          maintenance={workspace.maintenance}
          drivers={workspace.drivers}
          bookings={workspace.bookings}
          expenses={workspace.expenses}
          onRefresh={loadWorkspace}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'drivers' && (
        <DriversView
          drivers={workspace.drivers}
          trips={workspace.trips}
          driverPayments={workspace.driver_payments}
          onRefresh={loadWorkspace}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'trips' && (
        <TripsRoutesView
          agency={workspace.settings}
          trips={workspace.trips}
          vehicles={workspace.vehicles}
          drivers={workspace.drivers}
          onRefresh={loadWorkspace}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'expenses' && (
        <ExpensesView
          expenses={workspace.expenses}
          trips={workspace.trips}
          vehicles={workspace.vehicles}
          drivers={workspace.drivers}
          autoOpenModal={autoOpenExpense}
          onConsumeAutoOpen={() => setAutoOpenExpense(false)}
          onRefresh={loadWorkspace}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'accounts' && (
        <AccountsView
          bookings={workspace.bookings}
          trips={workspace.trips}
          drivers={workspace.drivers}
          expenses={workspace.expenses}
          customerPayments={workspace.customer_payments}
          driverPayments={workspace.driver_payments}
          onRefresh={loadWorkspace}
          canArchive={user.role === 'owner' || user.role === 'admin'}
        />
      )}

      {effectiveSection === 'reports' && (
        <ReportsView
          agency={workspace.settings}
          bookings={workspace.bookings}
          trips={workspace.trips}
          customers={workspace.customers}
          vehicles={workspace.vehicles}
          drivers={workspace.drivers}
          expenses={workspace.expenses}
          driverPayments={workspace.driver_payments}
          maintenance={workspace.maintenance}
          documents={workspace.documents}
        />
      )}

      {effectiveSection === 'driver_mode' && (
        <DriverModeView
          driverName={user.full_name}
          trips={
            user.role === 'driver'
              ? workspace.trips
              : workspace.trips.filter((t) => Boolean(t.driver_id))
          }
          vehicles={workspace.vehicles}
          expenses={workspace.expenses}
          driverPayments={workspace.driver_payments}
          onRefresh={loadWorkspace}
        />
      )}

      {effectiveSection === 'website_admin' && (
        <WebsiteAdminPanel
          config={websiteConfig}
          onConfigSaved={setWebsiteConfig}
          onRefreshWorkspace={loadWorkspace}
          onOpenPublicWebsite={backToWebsite}
        />
      )}

      {effectiveSection === 'settings' && (
        <SettingsView
          currentUser={user}
          settings={workspace.settings}
          users={workspace.users}
          drivers={workspace.drivers}
          auditLogs={workspace.audit_logs}
          onRefresh={loadWorkspace}
          websiteConfig={websiteConfig}
          onWebsiteConfigSaved={setWebsiteConfig}
          onOpenPublicWebsite={backToWebsite}
        />
      )}

      {effectiveSection === 'archive_management' && (
        <ArchiveManagementView onRefresh={loadWorkspace} />
      )}

      {activeDocument && (
        <DocumentModal
          agency={workspace.settings}
          booking={activeDocument.booking}
          initialType={activeDocument.type}
          vehicle={workspace.vehicles.find((v) => v.id === activeDocument.booking.assigned_vehicle_id)}
          driver={workspace.drivers.find((d) => d.id === activeDocument.booking.assigned_driver_id)}
          onClose={() => setActiveDocument(null)}
          onSaved={loadWorkspace}
        />
      )}
      {excelImportOpen && (
        <ExcelWorkbookImportModal
          bookings={workspace.bookings}
          balanceSheetEntries={workspace.balance_sheet_entries || []}
          advanceBookings={workspace.advance_bookings || []}
          onClose={() => setExcelImportOpen(false)}
          onImported={loadWorkspace}
        />
      )}
      <OfflineIndicator />
    </AppShell>
  );
}
