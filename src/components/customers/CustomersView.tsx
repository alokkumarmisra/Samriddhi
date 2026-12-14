import React, { useMemo, useState } from 'react';
import { CalendarPlus, Check, Edit, Plus, Search, X } from 'lucide-react';
import type { Booking, Customer, CustomerPayment } from '../../types/tms';
import { calculateNetCustomerReceived } from '../../utils/calculations';
import { formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface CustomersViewProps {
  customers: Customer[];
  bookings: Booking[];
  customerPayments: CustomerPayment[];
  autoOpenModal?: boolean;
  onConsumeAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onRepeatBooking: (customer: Customer) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  bookings,
  customerPayments,
  autoOpenModal,
  onConsumeAutoOpen,
  onRefresh,
  onRepeatBooking,
}) => {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(customers[0]?.id || null);
  const [modalOpen, setModalOpen] = useState(Boolean(autoOpenModal));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    mobile: '',
    whatsapp: '',
    email: '',
    address: '',
    gst_number: '',
    company_name: '',
    category: 'Individual' as Customer['category'],
    notes: '',
  });

  React.useEffect(() => {
    if (autoOpenModal) {
      setModalOpen(true);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenModal]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.company_name.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const selectedCustomer = customers.find((c) => c.id === selectedId) || filtered[0] || null;

  const customerStats = useMemo(() => {
    if (!selectedCustomer) return null;
    const cBookings = bookings.filter((b) => b.customer_id === selectedCustomer.id);
    const active = cBookings.filter((b) => b.status !== 'Cancelled' && b.status !== 'Enquiry' && b.status !== 'Quotation Sent');
    const cPayments = customerPayments.filter((p) => p.customer_id === selectedCustomer.id);
    const totalBilled = active.reduce((s, b) => s + (Number(b.total_amount) || 0), 0);
    const totalReceived = calculateNetCustomerReceived(cPayments);
    const outstanding = Math.max(0, totalBilled - totalReceived);
    const today = new Date().toISOString().slice(0, 10);
    const upcoming = cBookings.filter((b) => b.journey_start_date >= today && b.status !== 'Cancelled' && b.status !== 'Completed');
    const previous = cBookings.filter((b) => b.status === 'Completed' || b.journey_start_date < today);
    return { cBookings, cPayments, totalBilled, totalReceived, outstanding, upcoming, previous };
  }, [selectedCustomer, bookings, customerPayments]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await tmsApi.createCustomer(form);
      await onRefresh();
      setSelectedId(res.customer.id);
      setModalOpen(false);
      setForm({
        full_name: '',
        mobile: '',
        whatsapp: '',
        email: '',
        address: '',
        gst_number: '',
        company_name: '',
        category: 'Individual',
        notes: '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer.');
    } finally {
      setSaving(false);
    }
  };

  const openEditCustomer = (c: Customer) => {
    setEditingId(c.id);
    setForm({
      full_name: c.full_name,
      mobile: c.mobile,
      whatsapp: c.whatsapp || '',
      email: c.email || '',
      address: c.address || '',
      gst_number: c.gst_number || '',
      company_name: c.company_name || '',
      category: c.category,
      notes: c.notes || '',
    });
    setModalOpen(true);
    setError('');
  };

  const handleUpdateCustomer = async (id: string) => {
    setSaving(true);
    setError('');
    try {
      await tmsApi.updateCustomer(id, form);
      await onRefresh();
      setEditingId(null);
      setForm({
        full_name: '',
        mobile: '',
        whatsapp: '',
        email: '',
        address: '',
        gst_number: '',
        company_name: '',
        category: 'Individual',
        notes: '',
      });
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update customer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, company, mobile..."
            aria-label="Search customers"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" /> Add Customer
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Directory List */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
            Customer Directory ({filtered.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
            {filtered.map((c) => {
              const active = selectedCustomer?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    active
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {c.full_name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">{c.customer_code}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditCustomer(c);
                      }}
                      disabled={editingId !== null && editingId !== c.id}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-300"
                    >
                      {editingId === c.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatIndianMobile(c.mobile)} · {c.category}
                    {c.company_name ? ` · ${c.company_name}` : ''}
                  </p>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">No customers match your search.</p>
            )}
          </div>
        </div>

        {/* Selected Customer Ledger Profile */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          {selectedCustomer && customerStats ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 font-mono">
                    {selectedCustomer.customer_code} · {selectedCustomer.category}
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedCustomer.full_name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    {formatIndianMobile(selectedCustomer.mobile)}
                    {selectedCustomer.email ? ` · ${selectedCustomer.email}` : ''}
                    {selectedCustomer.gst_number ? ` · GSTIN ${selectedCustomer.gst_number}` : ''}
                  </p>
                  {selectedCustomer.address && (
                    <p className="text-xs text-slate-500 mt-0.5">{selectedCustomer.address}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRepeatBooking(selectedCustomer)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" /> Repeat Booking
                </button>
                <button
                  type="button"
                  onClick={() => openEditCustomer(selectedCustomer!)}
                  disabled={editingId !== null && editingId !== selectedCustomer?.id}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 whitespace-nowrap shrink-0"
                >
                  {editingId === selectedCustomer?.id ? (
                    <Check className="w-3 h-3 animate-spin" />
                  ) : (
                    <Edit className="w-3 h-3" />
                  )}
                  Edit
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Total Bookings</p>
                  <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    {customerStats.cBookings.length}
                  </p>
                  <p className="text-[11px] text-slate-500">{customerStats.upcoming.length} upcoming</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Total Billed</p>
                  <p className="text-lg font-bold font-mono tabular-nums mt-0.5">
                    {formatINR(customerStats.totalBilled)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Total Received</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatINR(customerStats.totalReceived)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] text-slate-500">Outstanding</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                    {formatINR(customerStats.outstanding)}
                  </p>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  Booking & Trip History ({customerStats.cBookings.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {customerStats.cBookings.map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {b.booking_number} · {b.pickup_location} → {b.destination}
                        </p>
                        <p className="text-slate-500">
                          {formatINDate(b.journey_start_date)} · {b.vehicle_category} · {b.status}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-semibold">{formatINR(b.total_amount)}</p>
                        <p className="text-slate-500">Due {formatINR(b.remaining_balance)}</p>
                      </div>
                    </div>
                  ))}
                  {customerStats.cBookings.length === 0 && (
                    <p className="py-4 text-slate-500">No bookings recorded yet for this customer.</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-2">
                  Payment Ledger ({customerStats.cPayments.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {customerStats.cPayments.map((p) => (
                    <div key={p.id} className="py-2 flex items-center justify-between">
                      <span>
                        <strong className="font-mono">{p.receipt_number}</strong> · {p.payment_type} ({p.payment_method}) · {formatINDate(p.payment_date)}
                      </span>
                      <span className={`font-mono font-semibold ${p.payment_type === 'Refund' ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {p.payment_type === 'Refund' ? '-' : '+'}
                        {formatINR(p.amount)}
                      </span>
                    </div>
                  ))}
                  {customerStats.cPayments.length === 0 && (
                    <p className="py-3 text-slate-500">No payment receipts logged yet.</p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <p className="py-12 text-center text-xs text-slate-500">Select a customer to view full history and ledger.</p>
          )}
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editingId ? 'Edit Customer' : 'Add New Customer'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close customer modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingId) {
                  handleUpdateCustomer(editingId);
                } else {
                  handleSave(e);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="c-name" className="block font-medium mb-1">Full Name *</label>
                  <input id="c-name" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="c-mobile" className="block font-medium mb-1">Mobile Number *</label>
                  <input id="c-mobile" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value, whatsapp: form.whatsapp || e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="c-email" className="block font-medium mb-1">Email</label>
                  <input id="c-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="c-cat" className="block font-medium mb-1">Category</label>
                  <select id="c-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Customer['category'] })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="Individual">Individual</option>
                    <option value="Corporate">Corporate</option>
                    <option value="Travel Agent">Travel Agent</option>
                    <option value="VIP">VIP</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="c-company" className="block font-medium mb-1">Company Name</label>
                  <input id="c-company" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
                <div>
                  <label htmlFor="c-gst" className="block font-medium mb-1">GSTIN</label>
                  <input id="c-gst" value={form.gst_number} onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </div>
              </div>
              <div>
                <label htmlFor="c-address" className="block font-medium mb-1">Address</label>
                <input id="c-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold">
                  {saving ? 'Saving...' : editingId ? 'Update Customer' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
