import React, { useMemo, useState } from 'react';
import { Car, Check, Edit, Plus, Wrench, X } from 'lucide-react';
import type { Booking, Driver, Expense, Vehicle, VehicleMaintenance } from '../../types/tms';
import { getExpiryStatus } from '../../utils/calculations';
import { formatINDate, formatINR } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface VehiclesViewProps {
  vehicles: Vehicle[];
  maintenance: VehicleMaintenance[];
  drivers: Driver[];
  bookings: Booking[];
  expenses: Expense[];
  onRefresh: () => Promise<void>;
}

const DEFAULT_CATEGORIES = [
  'Hatchback',
  'Sedan',
  'SUV',
  'MUV',
  'Innova',
  '17-Seater Traveller',
  '25-Seater Traveller',
  'Force Urbania',
  'Bus',
];

export const VehiclesView: React.FC<VehiclesViewProps> = ({
  vehicles,
  maintenance,
  drivers,
  bookings,
  expenses,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'fleet' | 'calendar' | 'maintenance'>('fleet');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [mntVehicle, setMntVehicle] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    registration_number: '',
    vehicle_name: '',
    category: 'Innova',
    custom_category: '',
    seating_capacity: 7,
    model_year: '2025',
    fuel_type: 'Diesel' as Vehicle['fuel_type'],
    current_km: 0,
    default_per_km_rate: 18,
    insurance_expiry: '',
    fitness_expiry: '',
    permit_expiry: '',
    puc_expiry: '',
    assigned_driver_id: '',
    status: 'Available' as Vehicle['status'],
    notes: '',
  });

  const [mntForm, setMntForm] = useState({
    service_date: new Date().toISOString().slice(0, 10),
    service_type: 'Periodic Service',
    odometer_km: 0,
    cost: 0,
    next_due_date: '',
    vendor: '',
    notes: '',
  });

  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);

  // 7-day rolling fleet availability calendar
  const next7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }, []);

  const vehicleProfitability = useMemo(() => {
    const map = new Map<string, { revenue: number; expenses: number; trips: number }>();
    for (const v of vehicles) map.set(v.id, { revenue: 0, expenses: 0, trips: 0 });
    for (const b of bookings) {
      if (!b.assigned_vehicle_id || b.status === 'Cancelled' || b.status === 'Enquiry' || b.status === 'Quotation Sent') continue;
      const entry = map.get(b.assigned_vehicle_id);
      if (entry) {
        entry.revenue += Number(b.total_amount) || 0;
        entry.trips += 1;
      }
    }
    for (const e of expenses) {
      if (!e.vehicle_id) continue;
      const entry = map.get(e.vehicle_id);
      if (entry) entry.expenses += Number(e.amount) || 0;
    }
    return map;
  }, [vehicles, bookings, expenses]);

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const finalCategory = form.custom_category.trim() || form.category;
      await tmsApi.createVehicle({
        ...form,
        category: finalCategory,
        assigned_driver_id: form.assigned_driver_id || null,
      });
      await onRefresh();
      setAddModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const openEditVehicle = (v: Vehicle) => {
    setEditingId(v.id);
    setForm({
      registration_number: v.registration_number,
      vehicle_name: v.vehicle_name,
      category: v.category,
      custom_category: '',
      seating_capacity: v.seating_capacity,
      model_year: v.model_year,
      fuel_type: v.fuel_type,
      current_km: v.current_km,
      default_per_km_rate: v.default_per_km_rate,
      insurance_expiry: v.insurance_expiry,
      fitness_expiry: v.fitness_expiry,
      permit_expiry: v.permit_expiry,
      puc_expiry: v.puc_expiry,
      assigned_driver_id: v.assigned_driver_id || '',
      status: v.status,
      notes: v.notes || '',
    });
    setAddModalOpen(true);
    setError('');
  };

  const handleUpdateVehicle = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      const finalCategory = form.custom_category.trim() || form.category;
      await tmsApi.updateVehicle(id, {
        ...form,
        category: finalCategory,
        assigned_driver_id: form.assigned_driver_id || null,
      });
      await onRefresh();
      setEditingId(null);
      setAddModalOpen(false);
      setForm({
        registration_number: '',
        vehicle_name: '',
        category: 'Innova',
        custom_category: '',
        seating_capacity: 7,
        model_year: '2025',
        fuel_type: 'Diesel',
        current_km: 0,
        default_per_km_rate: 18,
        insurance_expiry: '',
        fitness_expiry: '',
        permit_expiry: '',
        puc_expiry: '',
        assigned_driver_id: '',
        status: 'Available',
        notes: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mntVehicle) return;
    setSaving(true);
    try {
      await tmsApi.addMaintenance(mntVehicle.id, mntForm);
      await onRefresh();
      setMntVehicle(null);
    } finally {
      setSaving(false);
    }
  };

  const renderExpiryText = (label: string, date: string) => {
    const { status } = getExpiryStatus(date);
    const cls =
      status === 'expired'
        ? 'text-red-600 dark:text-red-400 font-semibold'
        : status === 'expiring_soon'
        ? 'text-amber-600 dark:text-amber-400 font-semibold'
        : 'text-slate-600 dark:text-slate-400';
    return (
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-500">{label}</span>
        <span className={`font-mono tabular-nums ${cls}`}>
          {date ? formatINDate(date) : '—'}
          {status === 'expired' ? ' (Expired)' : status === 'expiring_soon' ? ' (Soon)' : ''}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ['fleet', `Fleet Directory (${vehicles.length})`],
              ['calendar', 'Availability Calendar'],
              ['maintenance', `Maintenance (${maintenance.length})`],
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

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Add Vehicle
        </button>
      </div>

      {/* TAB 1: Fleet Cards with Profitability & Document Expiry */}
      {tab === 'fleet' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {vehicles.map((v) => {
            const prof = vehicleProfitability.get(v.id) || { revenue: 0, expenses: 0, trips: 0 };
            const net = prof.revenue - prof.expenses;
            const drv = v.assigned_driver_id ? driverMap.get(v.assigned_driver_id) : null;
            return (
              <article
                key={v.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                  {v.photo_url ? (
                    <img
                      src={v.photo_url}
                      alt={v.vehicle_name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <Car className="w-10 h-10" />
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-mono text-slate-500">
                          {v.registration_number} · {v.category} · {v.seating_capacity} Seats
                        </p>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                          {v.vehicle_name}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          v.status === 'Available'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : v.status === 'On Trip'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {v.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                      Odometer: {v.current_km.toLocaleString('en-IN')} km · ₹{v.default_per_km_rate}/km · {v.fuel_type}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Primary Driver: {drv ? drv.full_name : 'Unassigned'}
                    </p>

                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                      {renderExpiryText('Insurance', v.insurance_expiry)}
                      {renderExpiryText('Permit', v.permit_expiry)}
                      {renderExpiryText('Fitness', v.fitness_expiry)}
                      {renderExpiryText('PUC', v.puc_expiry)}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div className="font-mono tabular-nums">
                      <span className="text-slate-500">Net Profit: </span>
                      <strong className={net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                        {formatINR(net)}
                      </strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditVehicle(v)}
                        disabled={editingId !== null && editingId !== v.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-300"
                      >
                        {editingId === v.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMntVehicle(v);
                          setMntForm((f) => ({ ...f, odometer_km: v.current_km }));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                      >
                        <Wrench className="w-3 h-3" /> Log Service
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 2: 7-Day Vehicle Availability Calendar */}
      {tab === 'calendar' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Vehicle</th>
                {next7Days.map((day) => (
                  <th key={day} className="px-3 py-3 font-mono font-medium text-center">
                    {formatINDate(day)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {vehicles.map((v) => (
                <tr key={v.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-white">{v.vehicle_name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{v.registration_number}</p>
                  </td>
                  {next7Days.map((day) => {
                    const booked = bookings.find(
                      (b) =>
                        b.assigned_vehicle_id === v.id &&
                        b.status !== 'Cancelled' &&
                        b.journey_start_date <= day &&
                        b.journey_end_date >= day
                    );
                    return (
                      <td key={day} className="px-2 py-3 text-center">
                        {v.status === 'Maintenance' ? (
                          <span className="text-red-600 dark:text-red-400 font-medium">Service</span>
                        ) : booked ? (
                          <div className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-mono text-[11px]">
                            {booked.destination}
                          </div>
                        ) : (
                          <span className="text-emerald-700 dark:text-emerald-400">Free</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Maintenance Records */}
      {tab === 'maintenance' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Vehicle</th>
                <th className="px-4 py-3 font-medium">Service Type & Vendor</th>
                <th className="px-4 py-3 font-medium text-right">Odometer</th>
                <th className="px-4 py-3 font-medium text-right">Cost</th>
                <th className="px-4 py-3 font-medium text-right">Next Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {maintenance.map((m) => {
                const v = vehicles.find((x) => x.id === m.vehicle_id);
                return (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-mono">{formatINDate(m.service_date)}</td>
                    <td className="px-4 py-3 font-medium">{v ? `${v.vehicle_name} (${v.registration_number})` : '—'}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{m.service_type}</p>
                      <p className="text-slate-500">{m.vendor}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-right">{m.odometer_km.toLocaleString('en-IN')} km</td>
                    <td className="px-4 py-3 font-mono text-right font-semibold">{formatINR(m.cost)}</td>
                    <td className="px-4 py-3 font-mono text-right">{formatINDate(m.next_due_date)}</td>
                  </tr>
                );
              })}
              {maintenance.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No maintenance logs recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Vehicle Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingId ? 'Edit Fleet Vehicle' : 'Add Fleet Vehicle'}
              </h2>
              <button type="button" onClick={() => setAddModalOpen(false)} aria-label="Close vehicle modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingId) {
                  handleUpdateVehicle(editingId);
                } else {
                  handleAddVehicle(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="v-reg" className="block font-medium mb-1">Registration Number *</label>
                  <input id="v-reg" required placeholder="RJ-14-TD-5510" value={form.registration_number} onChange={(e) => setForm({ ...form, registration_number: e.target.value })} className="w-full px-3 py-2 font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-name" className="block font-medium mb-1">Vehicle Name / Model *</label>
                  <input id="v-name" required placeholder="Toyota Innova Crysta" value={form.vehicle_name} onChange={(e) => setForm({ ...form, vehicle_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-cat" className="block font-medium mb-1">Category</label>
                  <select id="v-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {DEFAULT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="v-custom-cat" className="block font-medium mb-1">Or Custom Category</label>
                  <input id="v-custom-cat" placeholder="e.g. Volvo 45-Seater" value={form.custom_category} onChange={(e) => setForm({ ...form, custom_category: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-seats" className="block font-medium mb-1">Seating Capacity</label>
                  <input id="v-seats" type="number" min={1} value={form.seating_capacity} onChange={(e) => setForm({ ...form, seating_capacity: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-rate" className="block font-medium mb-1">Default Per KM Rate (₹)</label>
                  <input id="v-rate" type="number" min={0} value={form.default_per_km_rate} onChange={(e) => setForm({ ...form, default_per_km_rate: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-ins" className="block font-medium mb-1">Insurance Expiry</label>
                  <input id="v-ins" type="date" value={form.insurance_expiry} onChange={(e) => setForm({ ...form, insurance_expiry: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-permit" className="block font-medium mb-1">Permit Expiry</label>
                  <input id="v-permit" type="date" value={form.permit_expiry} onChange={(e) => setForm({ ...form, permit_expiry: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-fit" className="block font-medium mb-1">Fitness Expiry</label>
                  <input id="v-fit" type="date" value={form.fitness_expiry} onChange={(e) => setForm({ ...form, fitness_expiry: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="v-puc" className="block font-medium mb-1">PUC Expiry</label>
                  <input id="v-puc" type="date" value={form.puc_expiry} onChange={(e) => setForm({ ...form, puc_expiry: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setAddModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Saving...' : editingId ? 'Update Vehicle' : 'Add Vehicle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Maintenance Modal */}
      {mntVehicle && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Log Service — {mntVehicle.registration_number}</h2>
              <button type="button" onClick={() => setMntVehicle(null)} aria-label="Close maintenance modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddMaintenance} className="space-y-3 text-xs">
              <div>
                <label htmlFor="m-type" className="block font-medium mb-1">Service Type *</label>
                <input id="m-type" required value={mntForm.service_type} onChange={(e) => setMntForm({ ...mntForm, service_type: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-date" className="block font-medium mb-1">Service Date</label>
                  <input id="m-date" type="date" value={mntForm.service_date} onChange={(e) => setMntForm({ ...mntForm, service_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="m-cost" className="block font-medium mb-1">Cost (₹)</label>
                  <input id="m-cost" type="number" min={0} value={mntForm.cost} onChange={(e) => setMntForm({ ...mntForm, cost: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div>
                <label htmlFor="m-vendor" className="block font-medium mb-1">Workshop / Vendor</label>
                <input id="m-vendor" value={mntForm.vendor} onChange={(e) => setMntForm({ ...mntForm, vendor: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <p className="text-[11px] text-slate-500">Maintenance cost automatically syncs to your Business Expense ledger.</p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setMntVehicle(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  Save Maintenance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
