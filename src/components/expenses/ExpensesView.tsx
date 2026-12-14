import React, { useMemo, useState } from 'react';
import { Check, Edit, Plus, X } from 'lucide-react';
import type {
  Driver,
  Expense,
  ExpenseCategory,
  PaymentMethod,
  Trip,
  Vehicle,
} from '../../types/tms';
import { formatINDate, formatINR } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface ExpensesViewProps {
  expenses: Expense[];
  trips: Trip[];
  vehicles: Vehicle[];
  drivers: Driver[];
  autoOpenModal?: boolean;
  onConsumeAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Fuel',
  'Toll',
  'Parking',
  'Driver Allowance',
  'Driver Salary',
  'Vehicle Maintenance',
  'Tyres',
  'Repairs',
  'Insurance',
  'Permit',
  'Tax',
  'Office Rent',
  'Staff Salary',
  'Marketing',
  'Commission',
  'Miscellaneous',
];

const PAYMENT_METHODS: PaymentMethod[] = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Other'];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  expenses,
  trips,
  vehicles,
  drivers,
  autoOpenModal,
  onConsumeAutoOpen,
  onRefresh,
}) => {
  const [scopeFilter, setScopeFilter] = useState<'all' | 'trip' | 'business'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [modalOpen, setModalOpen] = useState(Boolean(autoOpenModal));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    expense_date: new Date().toISOString().slice(0, 10),
    scope: 'trip' as 'trip' | 'business',
    category: 'Fuel' as ExpenseCategory,
    amount: 0,
    payment_method: 'UPI' as PaymentMethod,
    trip_id: '',
    vehicle_id: '',
    driver_id: '',
    description: '',
    receipt_name: '',
  });

  React.useEffect(() => {
    if (autoOpenModal) {
      setModalOpen(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenModal]);

  const filtered = useMemo(() => {
    return expenses.filter((e) => {
      if (scopeFilter !== 'all' && e.scope !== scopeFilter) return false;
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      return true;
    });
  }, [expenses, scopeFilter, categoryFilter]);

  const tripExpTotal = expenses.filter((e) => e.scope === 'trip').reduce((s, e) => s + Number(e.amount), 0);
  const bizExpTotal = expenses.filter((e) => e.scope === 'business').reduce((s, e) => s + Number(e.amount), 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const linkedTrip = trips.find((t) => t.id === form.trip_id);
      await tmsApi.createExpense({
        ...form,
        booking_id: linkedTrip?.booking_id || null,
        trip_id: form.trip_id || null,
        vehicle_id: form.vehicle_id || linkedTrip?.vehicle_id || null,
        driver_id: form.driver_id || linkedTrip?.driver_id || null,
      });
      await onRefresh();
      setModalOpen(false);
      setForm({
        expense_date: new Date().toISOString().slice(0, 10),
        scope: 'trip',
        category: 'Fuel',
        amount: 0,
        payment_method: 'UPI',
        trip_id: '',
        vehicle_id: '',
        driver_id: '',
        description: '',
        receipt_name: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const openEditExpense = (e: Expense) => {
    setEditingId(e.id);
    setForm({
      expense_date: e.expense_date,
      scope: e.scope,
      category: e.category,
      amount: e.amount,
      payment_method: e.payment_method,
      trip_id: e.trip_id || '',
      vehicle_id: e.vehicle_id || '',
      driver_id: e.driver_id || '',
      description: e.description || '',
      receipt_name: e.receipt_name || '',
    });
    setModalOpen(true);
    setError('');
  };

  const handleUpdateExpense = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      const linkedTrip = trips.find((t) => t.id === form.trip_id);
      await tmsApi.updateExpense(id, {
        ...form,
        booking_id: linkedTrip?.booking_id || null,
        trip_id: form.trip_id || null,
        vehicle_id: form.vehicle_id || linkedTrip?.vehicle_id || null,
        driver_id: form.driver_id || linkedTrip?.driver_id || null,
      });
      await onRefresh();
      setEditingId(null);
      setModalOpen(false);
      setForm({
        expense_date: new Date().toISOString().slice(0, 10),
        scope: 'trip',
        category: 'Fuel',
        amount: 0,
        payment_method: 'UPI',
        trip_id: '',
        vehicle_id: '',
        driver_id: '',
        description: '',
        receipt_name: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono tabular-nums">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="font-sans text-xs text-slate-500">Direct Trip Expenses</p>
          <p className="text-xl font-bold mt-1">{formatINR(tripExpTotal)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="font-sans text-xs text-slate-500">General Business Expenses</p>
          <p className="text-xl font-bold mt-1">{formatINR(bizExpTotal)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="font-sans text-xs text-slate-500">Combined Operating Outflow</p>
          <p className="text-xl font-bold mt-1">{formatINR(tripExpTotal + bizExpTotal)}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                ['all', 'All Expenses'],
                ['trip', 'Trip Expenses'],
                ['business', 'Business Overhead'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setScopeFilter(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  scopeFilter === k
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <select
            aria-label="Filter expenses by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
        >
          <Plus className="w-3.5 h-3.5" /> Record Expense
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">Expense ID & Date</th>
              <th className="px-4 py-3 font-medium">Category & Scope</th>
              <th className="px-4 py-3 font-medium">Linked Trip / Vehicle</th>
              <th className="px-4 py-3 font-medium">Description & Receipt</th>
              <th className="px-4 py-3 font-medium">Method</th>
              <th className="px-4 py-3 font-medium text-right">Amount</th>
              <th className="px-4 py-3 font-medium text-right">Edit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((e) => {
              const veh = vehicles.find((v) => v.id === e.vehicle_id);
              const trp = trips.find((t) => t.id === e.trip_id);
              return (
                <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono">
                    <p className="font-semibold text-slate-900 dark:text-white">{e.expense_number}</p>
                    <p className="text-[11px] text-slate-500">{formatINDate(e.expense_date)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-900 dark:text-white">{e.category}</p>
                    <p className="text-[11px] text-slate-500">
                      {e.scope === 'trip' ? 'Direct Trip Expense' : 'General Business'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {trp ? `${trp.trip_number}` : '—'}
                    {veh ? ` · ${veh.registration_number}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-800 dark:text-slate-200">{e.description || '—'}</p>
                    {e.receipt_name && <p className="text-[11px] font-mono text-slate-500">Receipt: {e.receipt_name}</p>}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{e.payment_method}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-slate-900 dark:text-white">
                    {formatINR(e.amount)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEditExpense(e)}
                      disabled={editingId !== null && editingId !== e.id}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300"
                    >
                      {editingId === e.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No expenses match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingId ? 'Edit Expense' : 'Record Expense'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close expense modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingId) {
                  handleUpdateExpense(editingId);
                } else {
                  handleSave(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="e-scope" className="block font-medium mb-1">Expense Type</label>
                  <select id="e-scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value as 'trip' | 'business' })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="trip">Direct Trip Expense</option>
                    <option value="business">General Business Expense</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="e-cat" className="block font-medium mb-1">Category</label>
                  <select id="e-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="e-amt" className="block font-medium mb-1">Amount (₹) *</label>
                  <input id="e-amt" type="number" min={1} required value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="e-date" className="block font-medium mb-1">Date</label>
                  <input id="e-date" type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="e-method" className="block font-medium mb-1">Payment Method</label>
                  <select id="e-method" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="e-trip" className="block font-medium mb-1">Related Trip</label>
                  <select id="e-trip" value={form.trip_id} onChange={(e) => setForm({ ...form, trip_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="">None</option>
                    {trips.map((t) => <option key={t.id} value={t.id}>{t.trip_number} ({t.destination})</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="e-veh" className="block font-medium mb-1">Vehicle</label>
                  <select id="e-veh" value={form.vehicle_id} onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="">None</option>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registration_number}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="e-drv" className="block font-medium mb-1">Driver</label>
                  <select id="e-drv" value={form.driver_id} onChange={(e) => setForm({ ...form, driver_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="">None</option>
                    {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="e-desc" className="block font-medium mb-1">Description</label>
                <input id="e-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Fuel station, toll plaza, or bill details" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label htmlFor="e-receipt" className="block font-medium mb-1">Receipt Reference / Upload File</label>
                <input
                  id="e-receipt"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setForm({ ...form, receipt_name: e.target.files?.[0]?.name || '' })}
                  className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border file:border-slate-300 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Saving...' : editingId ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
