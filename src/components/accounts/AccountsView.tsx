import React, { useMemo, useState } from 'react';
import { Check, Edit, Plus, X } from 'lucide-react';
import type {
  Booking,
  CustomerPayment,
  CustomerPaymentType,
  Driver,
  DriverPayment,
  DriverPaymentType,
  Expense,
  PaymentMethod,
  Trip,
} from '../../types/tms';
import { calculateFinancialSummary } from '../../utils/calculations';
import { formatINDate, formatINR } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface AccountsViewProps {
  bookings: Booking[];
  trips: Trip[];
  drivers: Driver[];
  expenses: Expense[];
  customerPayments: CustomerPayment[];
  driverPayments: DriverPayment[];
  onRefresh: () => Promise<void>;
}

const METHODS: PaymentMethod[] = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Other'];

export const AccountsView: React.FC<AccountsViewProps> = ({
  bookings,
  trips,
  drivers,
  expenses,
  customerPayments,
  driverPayments,
  onRefresh,
}) => {
  const [tab, setTab] = useState<'pnl' | 'pending_dues' | 'customer_payments' | 'driver_payments' | 'cashbook'>('pnl');
  const pendingBookings = useMemo(
    () => bookings.filter((b) => b.remaining_balance > 0 && b.status !== 'Cancelled'),
    [bookings]
  );
  const [custModal, setCustModal] = useState(false);
  const [drvModal, setDrvModal] = useState(false);
  const [custEditingId, setCustEditingId] = useState<string | null>(null);
  const [drvEditingId, setDrvEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [custForm, setCustForm] = useState({
    booking_id: bookings[0]?.id || '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_type: 'Partial' as CustomerPaymentType,
    amount: 0,
    payment_method: 'UPI' as PaymentMethod,
    reference_no: '',
    notes: '',
  });

  const [drvForm, setDrvForm] = useState({
    driver_id: drivers[0]?.id || '',
    trip_id: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_type: 'Allowance' as DriverPaymentType,
    amount: 0,
    payment_method: 'UPI' as PaymentMethod,
    reference_no: '',
    notes: '',
  });

  const summary = useMemo(
    () => calculateFinancialSummary(bookings, expenses, driverPayments),
    [bookings, expenses, driverPayments]
  );

  // Unified Daily Cash Book sorted chronologically
  const cashbookEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      date: string;
      ref: string;
      party: string;
      method: string;
      inflow: number;
      outflow: number;
    }> = [];

    for (const p of customerPayments) {
      const b = bookings.find((x) => x.id === p.booking_id);
      entries.push({
        id: p.id,
        date: p.payment_date,
        ref: p.receipt_number,
        party: `${b?.customer_name || 'Customer'} (${p.payment_type})`,
        method: p.payment_method,
        inflow: p.payment_type === 'Refund' ? 0 : p.amount,
        outflow: p.payment_type === 'Refund' ? p.amount : 0,
      });
    }
    for (const e of expenses) {
      entries.push({
        id: e.id,
        date: e.expense_date,
        ref: e.expense_number,
        party: `${e.category} — ${e.description || e.scope}`,
        method: e.payment_method,
        inflow: 0,
        outflow: e.amount,
      });
    }
    for (const dp of driverPayments) {
      const d = drivers.find((x) => x.id === dp.driver_id);
      entries.push({
        id: dp.id,
        date: dp.payment_date,
        ref: dp.voucher_number,
        party: `Driver: ${d?.full_name || 'Driver'} (${dp.payment_type})`,
        method: dp.payment_method,
        inflow: 0,
        outflow: dp.amount,
      });
    }
    return entries.sort((a, b) => b.date.localeCompare(a.date));
  }, [customerPayments, expenses, driverPayments, bookings, drivers]);

  const handleRecordCustomerPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await tmsApi.recordCustomerPayment(custForm);
      await onRefresh();
      setCustModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordDriverPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await tmsApi.recordDriverPayment({ ...drvForm, trip_id: drvForm.trip_id || null });
      await onRefresh();
      setDrvModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record driver payout.');
    } finally {
      setSaving(false);
    }
  };

  const openEditCustomerPayment = (p: CustomerPayment) => {
    setCustEditingId(p.id);
    setCustForm({
      booking_id: p.booking_id,
      payment_date: p.payment_date,
      payment_type: p.payment_type,
      amount: p.amount,
      payment_method: p.payment_method,
      reference_no: p.reference_no || '',
      notes: p.notes || '',
    });
    setCustModal(true);
    setError('');
  };

  const handleUpdateCustomerPayment = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      await tmsApi.updateCustomerPayment(id, custForm);
      await onRefresh();
      setCustEditingId(null);
      setCustModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer payment.');
    } finally {
      setSaving(false);
    }
  };

  const openEditDriverPayment = (p: DriverPayment) => {
    setDrvEditingId(p.id);
    setDrvForm({
      driver_id: p.driver_id,
      trip_id: p.trip_id || '',
      payment_date: p.payment_date,
      payment_type: p.payment_type,
      amount: p.amount,
      payment_method: p.payment_method,
      reference_no: p.reference_no || '',
      notes: p.notes || '',
    });
    setDrvModal(true);
    setError('');
  };

  const handleUpdateDriverPayment = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      await tmsApi.updateDriverPayment(id, { ...drvForm, trip_id: drvForm.trip_id || null });
      await onRefresh();
      setDrvEditingId(null);
      setDrvModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          {(
            [
              ['pnl', 'Profit & Loss'],
              ['pending_dues', `Pending Dues (${pendingBookings.length})`],
              ['customer_payments', `Customer Receipts (${customerPayments.length})`],
              ['driver_payments', `Driver Payouts (${driverPayments.length})`],
              ['cashbook', 'Daily Cash Book'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setError('');
              setCustForm((f) => ({ ...f, booking_id: pendingBookings[0]?.id || bookings[0]?.id || '' }));
              setCustModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Record Customer Payment
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setDrvForm((f) => ({ ...f, driver_id: drivers[0]?.id || '' }));
              setDrvModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" /> Pay Driver
          </button>
        </div>
      </div>

      {/* TAB: Pending Dues & Settlement Watchlist */}
      {tab === 'pending_dues' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">Open Customer &amp; Broker Receivables</h2>
              <p className="text-xs text-slate-500">
                Extracted from Samriddhi Travels ledger pending flags &amp; active trips
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-amber-700 dark:text-amber-400">
              {formatINR(summary.pendingCustomerPayments)}
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingBookings.map((b) => (
              <div
                key={b.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {b.booking_number} · {b.customer_name}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {b.pickup_location} → {b.destination} · {formatINDate(b.journey_start_date)}
                  </p>
                  {b.special_instructions && (
                    <p className="text-[11px] text-slate-500 truncate max-w-2xl">
                      {b.special_instructions}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-bold text-amber-700 dark:text-amber-400">
                      Due {formatINR(b.remaining_balance)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Total {formatINR(b.total_amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setCustForm({
                        booking_id: b.id,
                        payment_date: new Date().toISOString().slice(0, 10),
                        payment_type: 'Final',
                        amount: b.remaining_balance,
                        payment_method: 'UPI',
                        reference_no: '',
                        notes: `Settled pending due for ${b.booking_number}`,
                      });
                      setCustModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold whitespace-nowrap"
                  >
                    Settle
                  </button>
                </div>
              </div>
            ))}
            {pendingBookings.length === 0 && (
              <p className="p-8 text-center text-xs text-slate-500">
                All bookings are 100% cleared with zero pending customer balance.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Profit & Loss Statement */}
      {tab === 'pnl' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold">Income Statement & Profit & Loss</h2>
              <p className="text-xs text-slate-500">
                Transactional ledger — advance payments are counted once in collections and never duplicated on final settlement.
              </p>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs font-mono tabular-nums">
              <div className="py-2.5 flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-300">Gross Confirmed Trip Revenue</span>
                <span className="font-semibold text-slate-900 dark:text-white">{formatINR(summary.totalRevenue)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-300">Less: Direct Trip Expenses (Fuel, Toll, Parking, Bata)</span>
                <span className="text-red-600 dark:text-red-400">- {formatINR(summary.directTripExpenses)}</span>
              </div>
              <div className="py-2.5 flex justify-between bg-slate-50 dark:bg-slate-950 px-2 rounded">
                <span className="font-sans font-semibold text-slate-900 dark:text-white">Trip Gross Profit</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatINR(summary.tripProfit)}</span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="font-sans text-slate-600 dark:text-slate-300">Less: General Business Operating Expenses</span>
                <span className="text-red-600 dark:text-red-400">- {formatINR(summary.generalBusinessExpenses)}</span>
              </div>
              <div className="py-3 flex justify-between text-sm">
                <span className="font-sans font-bold text-slate-900 dark:text-white">Business Operating Net Profit</span>
                <span className={`font-bold ${summary.operatingProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                  {formatINR(summary.operatingProfit)}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold">Receivables & Payables Summary</h2>
            <div className="space-y-3 text-xs font-mono tabular-nums">
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-sans text-slate-500">Total Customer Receipts Collected</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">{formatINR(summary.totalCollected)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-sans text-slate-500">Customer Outstanding Receivables</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">{formatINR(summary.pendingCustomerPayments)}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="font-sans text-slate-500">Total Driver Settlements Paid</span>
                <span className="font-semibold">{formatINR(summary.totalDriverDisbursed)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Customer Payments */}
      {tab === 'customer_payments' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Receipt No.</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Booking & Customer</th>
                <th className="px-4 py-3 font-medium">Type & Method</th>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customerPayments.map((p) => {
                const b = bookings.find((x) => x.id === p.booking_id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{p.receipt_number}</td>
                    <td className="px-4 py-3 font-mono">{formatINDate(p.payment_date)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{b?.customer_name || '—'}</p>
                      <p className="font-mono text-[11px] text-slate-500">{b?.booking_number}</p>
                    </td>
                    <td className="px-4 py-3">{p.payment_type} · {p.payment_method}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{p.reference_no || '—'}</td>
                    <td className={`px-4 py-3 font-mono text-right font-semibold ${p.payment_type === 'Refund' ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {p.payment_type === 'Refund' ? '-' : '+'}
                      {formatINR(p.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditCustomerPayment(p)}
                        disabled={custEditingId !== null && custEditingId !== p.id}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300"
                      >
                        {custEditingId === p.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: Driver Payments */}
      {tab === 'driver_payments' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Voucher No.</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Driver</th>
                <th className="px-4 py-3 font-medium">Type & Method</th>
                <th className="px-4 py-3 font-medium">Notes</th>
                <th className="px-4 py-3 font-medium text-right">Amount</th>
                <th className="px-4 py-3 font-medium text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {driverPayments.map((p) => {
                const d = drivers.find((x) => x.id === p.driver_id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono font-semibold">{p.voucher_number}</td>
                    <td className="px-4 py-3 font-mono">{formatINDate(p.payment_date)}</td>
                    <td className="px-4 py-3 font-medium">{d?.full_name || '—'}</td>
                    <td className="px-4 py-3">{p.payment_type} · {p.payment_method}</td>
                    <td className="px-4 py-3 text-slate-500">{p.notes || '—'}</td>
                    <td className="px-4 py-3 font-mono text-right font-semibold">{formatINR(p.amount)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditDriverPayment(p)}
                        disabled={drvEditingId !== null && drvEditingId !== p.id}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300"
                      >
                        {drvEditingId === p.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: Daily Cash Book */}
      {tab === 'cashbook' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Ref No.</th>
                <th className="px-4 py-3 font-medium">Particulars</th>
                <th className="px-4 py-3 font-medium">Mode</th>
                <th className="px-4 py-3 font-medium text-right">Cash In</th>
                <th className="px-4 py-3 font-medium text-right">Cash Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
              {cashbookEntries.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3">{formatINDate(row.date)}</td>
                  <td className="px-4 py-3 font-semibold">{row.ref}</td>
                  <td className="px-4 py-3 font-sans">{row.party}</td>
                  <td className="px-4 py-3 font-sans text-slate-500">{row.method}</td>
                  <td className="px-4 py-3 text-right text-emerald-700 dark:text-emerald-400">
                    {row.inflow > 0 ? formatINR(row.inflow) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-red-600 dark:text-red-400">
                    {row.outflow > 0 ? formatINR(row.outflow) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Customer Payment Modal */}
      {custModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {custEditingId ? 'Edit Customer Payment' : 'Record Customer Payment / Refund'}
              </h2>
              <button type="button" onClick={() => setCustModal(false)} aria-label="Close payment modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (custEditingId) {
                  handleUpdateCustomerPayment(custEditingId);
                } else {
                  handleRecordCustomerPayment(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label htmlFor="cp-bk" className="block font-medium mb-1">Booking *</label>
                <select id="cp-bk" required value={custForm.booking_id} onChange={(e) => setCustForm({ ...custForm, booking_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_number} · {b.customer_name} (Due {formatINR(b.remaining_balance)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cp-type" className="block font-medium mb-1">Payment Type</label>
                  <select id="cp-type" value={custForm.payment_type} onChange={(e) => setCustForm({ ...custForm, payment_type: e.target.value as CustomerPaymentType })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Advance">Advance</option>
                    <option value="Partial">Partial</option>
                    <option value="Final">Final</option>
                    <option value="Refund">Refund</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-amt" className="block font-medium mb-1">Amount (₹) *</label>
                  <input id="cp-amt" type="number" min={1} required value={custForm.amount || ''} onChange={(e) => setCustForm({ ...custForm, amount: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="cp-method" className="block font-medium mb-1">Method</label>
                  <select id="cp-method" value={custForm.payment_method} onChange={(e) => setCustForm({ ...custForm, payment_method: e.target.value as PaymentMethod })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-ref" className="block font-medium mb-1">UTR / Ref No.</label>
                  <input id="cp-ref" value={custForm.reference_no} onChange={(e) => setCustForm({ ...custForm, reference_no: e.target.value })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setCustModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Recording...' : custEditingId ? 'Update Payment' : 'Save Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Driver Payment Modal */}
      {drvModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {drvEditingId ? 'Edit Driver Payment' : 'Record Driver Payment'}
              </h2>
              <button type="button" onClick={() => setDrvModal(false)} aria-label="Close driver payout modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (drvEditingId) {
                  handleUpdateDriverPayment(drvEditingId);
                } else {
                  handleRecordDriverPayment(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label htmlFor="dp-drv" className="block font-medium mb-1">Driver *</label>
                <select id="dp-drv" required value={drvForm.driver_id} onChange={(e) => setDrvForm({ ...drvForm, driver_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name} ({d.driver_code})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dp-type" className="block font-medium mb-1">Payout Type</label>
                  <select id="dp-type" value={drvForm.payment_type} onChange={(e) => setDrvForm({ ...drvForm, payment_type: e.target.value as DriverPaymentType })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Advance">Advance</option>
                    <option value="Allowance">Allowance</option>
                    <option value="Per Trip">Per Trip</option>
                    <option value="Salary">Salary</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="dp-amt" className="block font-medium mb-1">Amount (₹) *</label>
                  <input id="dp-amt" type="number" min={1} required value={drvForm.amount || ''} onChange={(e) => setDrvForm({ ...drvForm, amount: Number(e.target.value) })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="dp-trip" className="block font-medium mb-1">Related Trip</label>
                  <select id="dp-trip" value={drvForm.trip_id} onChange={(e) => setDrvForm({ ...drvForm, trip_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="">General / Salary</option>
                    {trips.map((t) => <option key={t.id} value={t.id}>{t.trip_number}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="dp-method" className="block font-medium mb-1">Method</label>
                  <select id="dp-method" value={drvForm.payment_method} onChange={(e) => setDrvForm({ ...drvForm, payment_method: e.target.value as PaymentMethod })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setDrvModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Recording...' : drvEditingId ? 'Update Voucher' : 'Save Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
