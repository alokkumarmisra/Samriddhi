import React, { useMemo, useState } from 'react';
import { Check, Edit, Plus, X } from 'lucide-react';
import type { Driver, DriverPayment, Trip } from '../../types/tms';
import { getExpiryStatus } from '../../utils/calculations';
import { formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface DriversViewProps {
  drivers: Driver[];
  trips: Trip[];
  driverPayments: DriverPayment[];
  onRefresh: () => Promise<void>;
}

export const DriversView: React.FC<DriversViewProps> = ({
  drivers,
  trips,
  driverPayments,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(drivers[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    mobile: '',
    email: '',
    address: '',
    licence_number: '',
    licence_expiry: '',
    emergency_contact: '',
    joining_date: new Date().toISOString().slice(0, 10),
    salary_type: 'Monthly' as Driver['salary_type'],
    monthly_salary: 18000,
    per_trip_rate: 500,
    daily_allowance: 400,
    bank_details: '',
  });

  const selected = drivers.find((d) => d.id === selectedId) || drivers[0] || null;

  const stats = useMemo(() => {
    if (!selected) return null;
    const dTrips = trips.filter((t) => t.driver_id === selected.id);
    const dPays = driverPayments.filter((p) => p.driver_id === selected.id);
    const totalKm = dTrips.reduce((s, t) => s + (Number(t.total_km) || 0), 0);
    const completed = dTrips.filter((t) => t.status === 'Completed').length;
    const active = dTrips.filter((t) => t.status === 'Started' || t.status === 'In Transit').length;
    const upcoming = dTrips.filter((t) => t.status === 'Scheduled').length;
    const earnedAllowances = dTrips.reduce((s, t) => s + (Number(t.driver_allowance) || 0), 0);
    const totalPaid = dPays.reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const advances = dPays.filter((p) => p.payment_type === 'Advance').reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const estimatedDue = Math.max(0, earnedAllowances + (selected.salary_type === 'Per Trip' ? completed * selected.per_trip_rate : 0) - totalPaid);
    return { dTrips, dPays, totalKm, completed, active, upcoming, totalPaid, advances, estimatedDue };
  }, [selected, trips, driverPayments]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await tmsApi.createDriver(form);
      await onRefresh();
      setSelectedId(res.driver.id);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create driver.');
    } finally {
      setSaving(false);
    }
  };

  const openEditDriver = (d: Driver) => {
    setEditingId(d.id);
    setForm({
      full_name: d.full_name,
      mobile: d.mobile,
      email: d.email || '',
      address: d.address || '',
      licence_number: d.licence_number || '',
      licence_expiry: d.licence_expiry || '',
      emergency_contact: d.emergency_contact || '',
      joining_date: d.joining_date || new Date().toISOString().slice(0, 10),
      salary_type: d.salary_type,
      monthly_salary: d.monthly_salary,
      per_trip_rate: d.per_trip_rate,
      daily_allowance: d.daily_allowance,
      bank_details: d.bank_details || '',
    });
    setModalOpen(true);
    setError('');
  };

  const handleUpdateDriver = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      await tmsApi.updateDriver(id, form);
      await onRefresh();
      setEditingId(null);
      setModalOpen(false);
      setForm({
        full_name: '',
        mobile: '',
        email: '',
        address: '',
        licence_number: '',
        licence_expiry: '',
        emergency_contact: '',
        joining_date: new Date().toISOString().slice(0, 10),
        salary_type: 'Monthly',
        monthly_salary: 18000,
        per_trip_rate: 500,
        daily_allowance: 400,
        bank_details: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage driver licences, salary models, trip performance, and settlements
        </p>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
        >
          <Plus className="w-3.5 h-3.5" /> Add Driver
        </button>
        <button
          type="button"
          onClick={() => openEditDriver(selected!)}
          disabled={editingId !== null && editingId !== selected?.id}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 whitespace-nowrap"
        >
          {editingId === selected?.id ? (
            <Check className="w-3 h-3 animate-spin" />
          ) : (
            <Edit className="w-3 h-3" />
          )}
          Edit
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
            Drivers ({drivers.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {drivers.map((d) => {
              const lic = getExpiryStatus(d.licence_expiry);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedId(d.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    selected?.id === d.id
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{d.full_name}</span>
                      <span
                        className={`text-xs font-medium ${
                          d.status === 'Available'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : d.status === 'On Trip'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditDriver(d);
                      }}
                      disabled={editingId !== null && editingId !== d.id}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-300"
                    >
                      {editingId === d.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono">
                    {d.driver_code} · {formatIndianMobile(d.mobile)} · {d.salary_type}
                  </p>
                  {(lic.status === 'expired' || lic.status === 'expiring_soon') && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 font-medium">
                      Licence {lic.status === 'expired' ? 'expired' : `expires in ${lic.daysRemaining}d`} ({formatINDate(d.licence_expiry)})
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          {selected && stats ? (
            <>
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {selected.driver_code} · Licence {selected.licence_number || '—'} (Exp: {formatINDate(selected.licence_expiry)})
                  </p>
                  <h2 className="text-lg font-bold mt-0.5">{selected.full_name}</h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {formatIndianMobile(selected.mobile)} · Emergency: {formatIndianMobile(selected.emergency_contact)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Compensation: {selected.salary_type} · Salary {formatINR(selected.monthly_salary)} · Per Trip {formatINR(selected.per_trip_rate)} · Bata {formatINR(selected.daily_allowance)}/day
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-sans text-slate-500">Trips Completed</p>
                  <p className="text-lg font-bold mt-0.5">{stats.completed}</p>
                  <p className="text-[11px] font-sans text-slate-500">{stats.active} live · {stats.upcoming} upcoming</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-sans text-slate-500">Total KM Driven</p>
                  <p className="text-lg font-bold mt-0.5">{stats.totalKm.toLocaleString('en-IN')}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-sans text-slate-500">Disbursed / Adv</p>
                  <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{formatINR(stats.totalPaid)}</p>
                  <p className="text-[11px] font-sans text-slate-500">Adv {formatINR(stats.advances)}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-sans text-slate-500">Pending Dues</p>
                  <p className="text-lg font-bold text-amber-700 dark:text-amber-400 mt-0.5">{formatINR(stats.estimatedDue)}</p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold mb-2">Driver Trip History ({stats.dTrips.length})</h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {stats.dTrips.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {t.trip_number} · {t.starting_location} → {t.destination}
                        </p>
                        <p className="text-slate-500">Status: {t.status} · Distance: {t.total_km || t.planned_distance_km} km</p>
                      </div>
                      <span className="font-mono font-semibold">Bata {formatINR(t.driver_allowance)}</span>
                    </div>
                  ))}
                  {stats.dTrips.length === 0 && <p className="py-4 text-slate-500">No trips assigned yet.</p>}
                </div>
              </div>
            </>
          ) : (
            <p className="py-10 text-center text-xs text-slate-500">Select a driver to view details.</p>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingId ? 'Edit Driver' : 'Add Driver'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close driver modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingId) {
                  handleUpdateDriver(editingId);
                } else {
                  handleCreate(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="d-name" className="block font-medium mb-1">Full Name *</label>
                  <input id="d-name" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="d-mobile" className="block font-medium mb-1">Mobile *</label>
                  <input id="d-mobile" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="d-lic" className="block font-medium mb-1">Driving Licence No.</label>
                  <input id="d-lic" value={form.licence_number} onChange={(e) => setForm({ ...form, licence_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="d-exp" className="block font-medium mb-1">Licence Expiry</label>
                  <input id="d-exp" type="date" value={form.licence_expiry} onChange={(e) => setForm({ ...form, licence_expiry: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="d-saltype" className="block font-medium mb-1">Salary Type</label>
                  <select id="d-saltype" value={form.salary_type} onChange={(e) => setForm({ ...form, salary_type: e.target.value as Driver['salary_type'] })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Monthly">Monthly</option>
                    <option value="Per Trip">Per Trip</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="d-bata" className="block font-medium mb-1">Daily Allowance (₹)</label>
                  <input id="d-bata" type="number" value={form.daily_allowance} onChange={(e) => setForm({ ...form, daily_allowance: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Saving...' : editingId ? 'Update Driver' : 'Save Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
