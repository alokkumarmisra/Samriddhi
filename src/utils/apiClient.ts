import type {
  AdvanceBooking,
  AgencySettings,
  ArchiveAuditEntry,
  ArchiveRecord,
  ArchiveRecordsResponse,
  ArchiveAuditResponse,
  AuditLog,
  AuthUser,
  BalanceSheetEntry,
  Booking,
  Customer,
  CustomerPayment,
  DevEmailMessage,
  DocumentRecord,
  Driver,
  DriverPayment,
  Expense,
  OfflineSyncItem,
  Trip,
  UserRole,
  Vehicle,
  VehicleMaintenance,
} from '../types/tms';
import type { WebsiteConfig } from './websiteCatalog';
import { isNativeMobileRuntime, resolveApiUrl } from './apiBase';

export interface WorkspacePayload {
  settings: AgencySettings;
  customers: Customer[];
  vehicles: Vehicle[];
  maintenance: VehicleMaintenance[];
  drivers: Driver[];
  bookings: Booking[];
  trips: Trip[];
  expenses: Expense[];
  customer_payments: CustomerPayment[];
  driver_payments: DriverPayment[];
  documents: DocumentRecord[];
  balance_sheet_entries: BalanceSheetEntry[];
  advance_bookings: AdvanceBooking[];
  users: AuthUser[];
  audit_logs: AuditLog[];
}

export interface RouteResult {
  waypoints: Array<{ lat: number; lng: number; label: string }>;
  coordinates: [number, number][];
  distanceKm: number;
  durationMins: number;
  provider: string;
}

/**
 * In-memory token store (never persisted to localStorage/sessionStorage for security).
 */
let activeBearerToken: string | null = null;

export function setAuthToken(token: string | null) {
  activeBearerToken = token;
}

export function getAuthToken(): string | null {
  return activeBearerToken;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (activeBearerToken) {
    headers.Authorization = `Bearer ${activeBearerToken}`;
  }
  const targetUrl = resolveApiUrl(
    path,
    isNativeMobileRuntime() ? import.meta.env.VITE_API_BASE_URL : undefined
  );
  const res = await fetch(targetUrl, { ...options, headers });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = { error: text || `Request failed (${res.status})` };
  }
  if (!res.ok) {
    throw new Error(String(parsed.error || `Request failed with status ${res.status}`));
  }
  return parsed as T;
}

export const tmsApi = {
  getPublicBranding: () =>
    apiFetch<{
      branding: Pick<AgencySettings, 'agency_name' | 'logo_url' | 'contact_number' | 'email_address'>;
      smtpConfigured: boolean;
      previewLoginEnabled: boolean;
      ownerSetupRequired?: boolean;
    }>('/api/public/branding'),

  setupOwner: (payload: { full_name: string; email: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/setup-owner', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getPublicWebsiteConfig: () =>
    apiFetch<{ config: WebsiteConfig }>('/api/public/website-config'),

  updateWebsiteConfig: (config: WebsiteConfig) =>
    apiFetch<{ config: WebsiteConfig }>('/api/website-config', {
      method: 'PUT',
      body: JSON.stringify(config),
    }),

  submitPublicEnquiry: (payload: {
    full_name: string;
    mobile: string;
    email?: string;
    package_title?: string;
    destination: string;
    pickup_location?: string;
    travel_date?: string;
    return_date?: string;
    travelers: number;
    notes?: string;
  }) =>
    apiFetch<{ ok: boolean; reference: string; message: string }>('/api/public/enquiry', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDevInbox: (email?: string) =>
    apiFetch<{ messages: DevEmailMessage[]; mode: string }>(
      `/api/auth/dev-inbox${email ? `?email=${encodeURIComponent(email)}` : ''}`
    ),

  register: (payload: { full_name: string; email: string; password: string }) =>
    apiFetch<{ message: string; deliveryMode: string; cooldownSeconds: number }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyOtp: (payload: { email: string; code: string; purpose: 'register' | 'login' | 'reset' }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestOtp: (payload: { email: string; purpose: 'register' | 'login' | 'reset' }) =>
    apiFetch<{ message: string; deliveryMode: string; cooldownSeconds: number }>('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetPassword: (payload: { email: string; code: string; new_password: string }) =>
    apiFetch<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  previewSession: (role: UserRole) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/preview-session', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),

  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getWorkspace: () => apiFetch<WorkspacePayload>('/api/workspace'),

  computeRoute: (places: string[]) =>
    apiFetch<RouteResult>('/api/maps/route', {
      method: 'POST',
      body: JSON.stringify({ places }),
    }),

  updateSettings: (settings: Partial<AgencySettings>) =>
    apiFetch<{ settings: AgencySettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  inviteUser: (payload: { full_name: string; email: string; role: UserRole; driver_id?: string | null }) =>
    apiFetch<{ message: string; deliveryMode: string }>('/api/users/invite', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleUserStatus: (userId: string, is_active: boolean) =>
    apiFetch<{ ok: boolean }>(`/api/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    }),

  updateUserRole: (userId: string, role: UserRole) =>
    apiFetch<{ ok: boolean }>(`/api/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  downloadBackup: () => apiFetch<Record<string, unknown>>('/api/admin/backup'),

  createCustomer: (payload: Partial<Customer>) =>
    apiFetch<{ customer: Customer }>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),

  updateCustomer: (id: string, payload: Partial<Customer>) =>
    apiFetch<{ customer: Customer }>(`/api/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createVehicle: (payload: Partial<Vehicle>) =>
    apiFetch<{ vehicle: Vehicle }>('/api/vehicles', { method: 'POST', body: JSON.stringify(payload) }),

  updateVehicle: (id: string, payload: Partial<Vehicle>) =>
    apiFetch<{ vehicle: Vehicle }>(`/api/vehicles/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  addMaintenance: (vehicleId: string, payload: Partial<VehicleMaintenance>) =>
    apiFetch<{ record: VehicleMaintenance }>(`/api/vehicles/${encodeURIComponent(vehicleId)}/maintenance`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createDriver: (payload: Partial<Driver>) =>
    apiFetch<{ driver: Driver }>('/api/drivers', { method: 'POST', body: JSON.stringify(payload) }),

  updateDriver: (id: string, payload: Partial<Driver>) =>
    apiFetch<{ driver: Driver }>(`/api/drivers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  createBooking: (payload: Record<string, unknown>) =>
    apiFetch<{ booking: Booking }>('/api/bookings', { method: 'POST', body: JSON.stringify(payload) }),

  updateBooking: (id: string, payload: Record<string, unknown>) =>
    apiFetch<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  convertBookingToTrip: (bookingId: string) =>
    apiFetch<{ trip: Trip; alreadyExisted?: boolean }>(`/api/bookings/${encodeURIComponent(bookingId)}/convert-trip`, {
      method: 'POST',
    }),

  operateTrip: (tripId: string, payload: Record<string, unknown>) =>
    apiFetch<{ trip: Trip }>(`/api/trips/${encodeURIComponent(tripId)}/operate`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  syncDriverOfflineQueue: (items: OfflineSyncItem[]) =>
    apiFetch<{ results: Array<{ idempotency_key: string; status: 'SYNCED' | 'CONFLICT'; message?: string }> }>(
      '/api/driver/sync',
      { method: 'POST', body: JSON.stringify({ items }) }
    ),

  createExpense: (payload: Partial<Expense>) =>
    apiFetch<{ expense: Expense }>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),

  recordCustomerPayment: (payload: Record<string, unknown>) =>
    apiFetch<{ payment: CustomerPayment }>('/api/payments/customer', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  recordDriverPayment: (payload: Record<string, unknown>) =>
    apiFetch<{ payment: DriverPayment }>('/api/payments/driver', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createDocument: (payload: { doc_type: 'quotation' | 'invoice'; booking_id: string }) =>
    apiFetch<{ document: DocumentRecord }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createBalanceSheetEntry: (payload: Partial<BalanceSheetEntry>) =>
    apiFetch<{ entry: BalanceSheetEntry }>('/api/balance-sheet', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBalanceSheetEntry: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/balance-sheet/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  createAdvanceBooking: (payload: Partial<AdvanceBooking>) =>
    apiFetch<{ advance_booking: AdvanceBooking }>('/api/advance-bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAdvanceBookingStatus: (id: string, status: 'Confirmed' | 'Converted' | 'Cancelled') =>
    apiFetch<{ advance_booking: AdvanceBooking }>(`/api/advance-bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  convertAdvanceBooking: (id: string) =>
    apiFetch<{ ok: boolean; booking_id: string; booking_number?: string; trip_id?: string; alreadyConverted?: boolean }>(
      `/api/advance-bookings/${encodeURIComponent(id)}/convert`,
      { method: 'POST' }
    ),

  deleteAdvanceBooking: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/advance-bookings/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Archive Management APIs
  getArchiveRecords: (params?: {
    module?: string;
    search?: string;
    archived_by?: string;
    page?: number;
    page_size?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.module) searchParams.set('module', params.module);
    if (params?.search) searchParams.set('search', params.search);
    if (params?.archived_by) searchParams.set('archived_by', params.archived_by);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.page_size) searchParams.set('page_size', String(params.page_size));
    return apiFetch<ArchiveRecordsResponse>(`/api/archive/records?${searchParams.toString()}`);
  },

  getArchiveRecord: (id: string) =>
    apiFetch<{ archive: ArchiveRecord; original_data: Record<string, unknown> | null; history: ArchiveAuditEntry[] }>(`/api/archive/records/${encodeURIComponent(id)}`),

  restoreArchiveRecord: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string; module: string }>(`/api/archive/records/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  getArchiveAudit: (params?: {
    module?: string;
    action?: string;
    user?: string;
    page?: number;
    page_size?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.module) searchParams.set('module', params.module);
    if (params?.action) searchParams.set('action', params.action);
    if (params?.user) searchParams.set('user', params.user);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.page_size) searchParams.set('page_size', String(params.page_size));
    return apiFetch<ArchiveAuditResponse>(`/api/archive/audit?${searchParams.toString()}`);
  },

  archiveCustomer: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/customers/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveDriver: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/drivers/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveVehicle: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/vehicles/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveBooking: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/bookings/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveTrip: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/trips/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveExpense: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/expenses/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveCustomerPayment: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/payments/customer/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveDriverPayment: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/payments/driver/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveDocument: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/documents/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  archiveAdvanceBooking: (id: string, reason?: string) =>
    apiFetch<{ ok: boolean; message: string; record_id: string }>(`/api/advance-bookings/${encodeURIComponent(id)}/archive`, {
      method: 'DELETE',
      body: JSON.stringify({ reason: reason || '' }),
    }),

  importThreeSheetWorkbook: (payload: {
    mode: 'merge' | 'replace';
    bookingInfoRows: unknown[];
    balanceSheetRows: unknown[];
    advanceBookingRows: unknown[];
    ignoredSheets: Array<{ name: string; reason: string }>;
  }) =>
    apiFetch<{
      ok: boolean;
      mode: string;
      imported: { booking_info: number; balance_sheet: number; advance_booking: number };
      ignored_sheets: Array<{ name: string; reason: string }>;
    }>('/api/workbook/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
