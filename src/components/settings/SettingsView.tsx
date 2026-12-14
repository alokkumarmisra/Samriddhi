import React, { useState } from 'react';
import { AlertCircle, Download, FileSpreadsheet, Save, Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { AdvanceBooking, AgencySettings, AuditLog, AuthUser, BalanceSheetEntry, Booking, Driver, UserRole } from '../../types/tms';
import { ROLE_LABELS } from '../../types/tms';
import { formatINDateTime } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';
import type { WebsiteConfig } from '../../utils/websiteCatalog';
import { WebsiteAdminPanel } from '../admin/WebsiteAdminPanel';
import { ExcelWorkbookImportModal } from '../workbook/ExcelWorkbookImportModal';

interface SettingsViewProps {
  currentUser: AuthUser;
  settings: AgencySettings;
  users: AuthUser[];
  drivers: Driver[];
  auditLogs: AuditLog[];
  onRefresh: () => Promise<void>;
  websiteConfig?: WebsiteConfig;
  onWebsiteConfigSaved?: (next: WebsiteConfig) => void;
  onOpenPublicWebsite?: () => void;
  bookings?: Booking[];
  balanceSheetEntries?: BalanceSheetEntry[];
  advanceBookings?: AdvanceBooking[];
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  settings,
  users,
  drivers,
  auditLogs,
  onRefresh,
  websiteConfig,
  onWebsiteConfigSaved,
  onOpenPublicWebsite,
  bookings = [],
  balanceSheetEntries = [],
  advanceBookings = [],
}) => {
  const [tab, setTab] = useState<'branding' | 'website' | 'users' | 'audit' | 'stack'>('branding');
  const [form, setForm] = useState<AgencySettings>(settings);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [cleanConfirm, setCleanConfirm] = useState(false);
  const [cleanConfirmText, setCleanConfirmText] = useState('');
  const [cleanSaving, setCleanSaving] = useState(false);
  const [excelImportOpen, setExcelImportOpen] = useState(false);

  const [inviteForm, setInviteForm] = useState({
    full_name: '',
    email: '',
    role: 'booking_manager' as UserRole,
    driver_id: '',
  });

  React.useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await tmsApi.updateSettings(form);
      await onRefresh();
      setNotice('Agency profile and branding updated across dashboard, quotations, and invoices.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await tmsApi.inviteUser({
        ...inviteForm,
        driver_id: inviteForm.role === 'driver' ? inviteForm.driver_id || null : null,
      });
      await onRefresh();
      setInviteForm({ full_name: '', email: '', role: 'booking_manager', driver_id: '' });
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite user.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u: AuthUser) => {
    try {
      await tmsApi.toggleUserStatus(u.id, !u.is_active);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status.');
    }
  };

  const handleRoleChange = async (userId: string, newRole: UserRole) => {
    try {
      await tmsApi.updateUserRole(userId, newRole);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role.');
    }
  };

  const handleBackupDownload = async () => {
    try {
      const data = await tmsApi.downloadBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tms-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Full database backup snapshot downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup download failed.');
    }
  };

  const handleCleanSystem = async () => {
    setCleanSaving(true);
    setError('');
    setNotice('');
    setCleanConfirm(false);
    try {
      const res = await tmsApi.cleanSystem();
      // onRefresh may fail with 401 if the session was invalidated; treat clean as success regardless
      try {
        await onRefresh();
      } catch {
        // Session may have been wiped; clean still succeeded
      }
      setNotice(
        `System cleaned. ${res.message} Deleted records: ${JSON.stringify(res.deleted)}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clean system.');
    } finally {
      setCleanSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ['branding', 'Agency Profile & Branding'],
              ...(websiteConfig && onWebsiteConfigSaved
                ? ([['website', 'Website & Theme Admin']] as const)
                : []),
              ['users', `Staff & RBAC (${users.length})`],
              ['audit', `Security Audit Logs (${auditLogs.length})`],
              ['stack', 'Open-Source Stack & Backup'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {currentUser.role === 'owner' && (
          <button
            type="button"
            onClick={handleBackupDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON Backup
          </button>
        )}
        {currentUser.role === 'owner' && (
          <button
            type="button"
            onClick={() => {
              setCleanConfirmText('');
              setCleanConfirm(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-red-500 dark:border-red-500 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/40"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clean System
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="px-4 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Clean System Confirmation Dialog */}
      {cleanConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-red-700 dark:text-red-400 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" /> Clean System
              </h2>
              <button
                type="button"
                onClick={() => setCleanConfirm(false)}
                aria-label="Close clean system dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-xs">
              This will permanently delete all customers, drivers, vehicles, bookings, trips,
              expenses, payments, documents, and audit logs. Only the Owner / Super Admin account
              and agency profile settings will be preserved. This action cannot be undone.
            </p>
            <div className="pt-4">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
                Type <span className="font-mono text-red-600 dark:text-red-400">CLEAN</span> to confirm:
              </label>
              <input
                type="text"
                value={cleanConfirmText}
                onChange={(e) => setCleanConfirmText(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-center font-mono text-xs uppercase border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 focus:ring-2 focus:ring-red-500 outline-none"
                maxLength={5}
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setCleanConfirm(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCleanSystem}
                disabled={cleanSaving || cleanConfirmText !== 'CLEAN'}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {cleanSaving ? 'Cleaning...' : 'Confirm Clean System'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Agency Configuration & Branding */}
      {tab === 'branding' && (
        <>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Excel Import
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Import data from a Google Sheet link or Excel file (Booking Info, Balance Sheet, Advance Booking). Data is appended/merged into the system.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExcelImportOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold w-fit"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel Import
          </button>
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 text-xs"
        >
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Configurable Agency Profile & Tax Details
            </h2>
            <p className="text-slate-500 mt-0.5">
              Update your travel agency identity anytime. Changes apply immediately to navigation, quotations, and GST invoices.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="s-name" className="block font-medium mb-1">Agency Name *</label>
              <input
                id="s-name"
                required
                value={form.agency_name}
                onChange={(e) => setForm({ ...form, agency_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-phone" className="block font-medium mb-1">Contact Number</label>
              <input
                id="s-phone"
                value={form.contact_number}
                onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-wa" className="block font-medium mb-1">WhatsApp Number</label>
              <input
                id="s-wa"
                value={form.whatsapp_number}
                onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-email" className="block font-medium mb-1">Email Address</label>
              <input
                id="s-email"
                type="email"
                value={form.email_address}
                onChange={(e) => setForm({ ...form, email_address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-web" className="block font-medium mb-1">Website</label>
              <input
                id="s-web"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-logo" className="block font-medium mb-1">Agency Logo URL</label>
              <input
                id="s-logo"
                value={form.logo_url}
                onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="s-addr" className="block font-medium mb-1">Business Address</label>
              <input
                id="s-addr"
                value={form.business_address}
                onChange={(e) => setForm({ ...form, business_address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-gstin" className="block font-medium mb-1">GSTIN</label>
              <input
                id="s-gstin"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-pan" className="block font-medium mb-1">PAN (Optional)</label>
              <input
                id="s-pan"
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-upi" className="block font-medium mb-1">UPI ID</label>
              <input
                id="s-upi"
                value={form.upi_id}
                onChange={(e) => setForm({ ...form, upi_id: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-bank" className="block font-medium mb-1">Bank Name</label>
              <input
                id="s-bank"
                value={form.bank_name}
                onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-acno" className="block font-medium mb-1">Account Number</label>
              <input
                id="s-acno"
                value={form.account_number}
                onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-ifsc" className="block font-medium mb-1">IFSC Code</label>
              <input
                id="s-ifsc"
                value={form.ifsc_code}
                onChange={(e) => setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-gstrate" className="block font-medium mb-1">Default GST Rate (%)</label>
              <input
                id="s-gstrate"
                type="number"
                min={0}
                max={28}
                value={form.default_gst_rate}
                onChange={(e) => setForm({ ...form, default_gst_rate: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="s-minkm" className="block font-medium mb-1">Default Min KM / Day</label>
              <input
                id="s-minkm"
                type="number"
                min={0}
                value={form.default_min_km_per_day}
                onChange={(e) => setForm({ ...form, default_min_km_per_day: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label htmlFor="s-terms" className="block font-medium mb-1">Business Terms & Conditions</label>
              <textarea
                id="s-terms"
                rows={3}
                value={form.terms_and_conditions}
                onChange={(e) => setForm({ ...form, terms_and_conditions: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Agency Configuration'}
            </button>
          </div>
        </form>
        </>
      )}

      {tab === 'website' && websiteConfig && onWebsiteConfigSaved && (
        <WebsiteAdminPanel
          config={websiteConfig}
          onConfigSaved={onWebsiteConfigSaved}
          onRefreshWorkspace={onRefresh}
          onOpenPublicWebsite={onOpenPublicWebsite}
        />
      )}

      {/* TAB 2: Staff & Driver Invitations + RBAC */}
      {tab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleInvite}
            className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
          >
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <UserPlus className="w-4 h-4" /> Invite Staff or Driver
            </h2>
            <p className="text-slate-500">
              Sends a 6-digit verification OTP to the invited email. They must verify before signing in.
            </p>
            <div>
              <label htmlFor="inv-name" className="block font-medium mb-1">Full Name *</label>
              <input id="inv-name" required value={inviteForm.full_name} onChange={(e) => setInviteForm({ ...inviteForm, full_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="inv-email" className="block font-medium mb-1">Email *</label>
              <input id="inv-email" type="email" required value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label htmlFor="inv-role" className="block font-medium mb-1">Assigned Role</label>
              <select id="inv-role" value={inviteForm.role} onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value as UserRole })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>
            {inviteForm.role === 'driver' && (
              <div>
                <label htmlFor="inv-drv" className="block font-medium mb-1">Link Driver Profile</label>
                <select id="inv-drv" value={inviteForm.driver_id} onChange={(e) => setInviteForm({ ...inviteForm, driver_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Select Driver</option>
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.driver_code})</option>)}
                </select>
              </div>
            )}
            <button type="submit" disabled={saving} className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
              Send Invitation OTP
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Email Status</th>
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{u.full_name}</p>
                      <p className="text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {currentUser.role === 'owner' ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                          className="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium text-slate-900 dark:text-white"
                        >
                          {Object.entries(ROLE_LABELS).map(([rKey, rLabel]) => (
                            <option key={rKey} value={rKey}>
                              {rLabel}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{ROLE_LABELS[u.role]}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{u.email_verified ? 'Verified' : 'Pending OTP'}</td>
                    <td className="px-4 py-3">
                      <span className={u.is_active ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-600 font-medium'}>
                        {u.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {currentUser.role === 'owner' && u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Audit Logs */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Timestamp</th>
                <th className="px-4 py-3 font-medium">Actor</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {formatINDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5">
                    {log.user_email} <span className="text-slate-500">({log.user_role})</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold">{log.action}</td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: 100% Free Open-Source Stack Architecture */}
      {tab === 'stack' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-bold">100% Free & Open-Source Software Stack (₹0 Software Licensing)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              ['Maps & Geocoding', 'Leaflet (BSD-2-Clause) + OpenStreetMap Tiles + Nominatim + OSRM Routing (Zero Google Maps billing)'],
              ['Relational Database', 'Node Built-in SQLite (WAL ACID) + Ready PostgreSQL / Self-Hosted Supabase Migration (/supabase/migrations/001_init_tms.sql)'],
              ['Charts & Analytics', 'Recharts (MIT License) powered exclusively by live database aggregates'],
              ['PDF & Excel Exports', 'jsPDF + jsPDF-AutoTable (MIT) + SpreadsheetML Excel Exporter (Zero commercial PDF server)'],
              ['Email OTP Delivery', 'Nodemailer (MIT-0) compatible with free Brevo (300 emails/day), Mailpit (self-hosted), or Gmail SMTP'],
              ['Mobile & Offline Driver App', 'Flutter + Dart + sqflite offline SQLite starter included in /mobile_app with idempotent sync API'],
            ].map(([title, desc]) => (
              <div key={title} className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
                <p className="text-slate-600 dark:text-slate-400 mt-1">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {excelImportOpen && (
        <ExcelWorkbookImportModal
          bookings={bookings}
          balanceSheetEntries={balanceSheetEntries}
          advanceBookings={advanceBookings}
          onClose={() => setExcelImportOpen(false)}
          onImported={onRefresh}
        />
      )}
    </div>
  );
};
