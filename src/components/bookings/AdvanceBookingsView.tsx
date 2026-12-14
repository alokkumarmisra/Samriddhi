import React, { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  CalendarClock,
  Check,
  Edit,
  FileSpreadsheet,
  Monitor,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { AdvanceBooking, PaymentMethod } from '../../types/tms';
import { formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface AdvanceBookingsViewProps {
  advanceBookings: AdvanceBooking[];
  onRefresh: () => Promise<void>;
  onConvertedToBooking: () => void;
}

export const AdvanceBookingsView: React.FC<AdvanceBookingsViewProps> = ({
  advanceBookings,
  onRefresh,
  onConvertedToBooking,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Confirmed' | 'Converted' | 'Cancelled'>('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  // Form state
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [bookedBy, setBookedBy] = useState('JustDial');
  const [sourceLocation, setSourceLocation] = useState('Gonda');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const [returnDate, setReturnDate] = useState(new Date().toISOString().slice(0, 10));
  const [vehiclePref, setVehiclePref] = useState('Maruti Suzuki Ertiga VXi CNG');
  const [tripType, setTripType] = useState<'Round Trip' | 'One Way'>('Round Trip');
  const [estimatedKm, setEstimatedKm] = useState('250');
  const [estimatedFare, setEstimatedFare] = useState('3500');
  const [advanceAmount, setAdvanceAmount] = useState('1000');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('UPI');
  const [receivedBy, setReceivedBy] = useState('Alok Misra');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return advanceBookings.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.advance_ref.toLowerCase().includes(q) ||
        a.customer_name.toLowerCase().includes(q) ||
        a.source_location.toLowerCase().includes(q) ||
        a.destination.toLowerCase().includes(q) ||
        a.booked_by.toLowerCase().includes(q)
      );
    });
  }, [advanceBookings, search, statusFilter]);

  const kpis = useMemo(() => {
    const confirmed = advanceBookings.filter((a) => a.status === 'Confirmed');
    const converted = advanceBookings.filter((a) => a.status === 'Converted');
    const totalAdvance = advanceBookings
      .filter((a) => a.status !== 'Cancelled')
      .reduce((s, a) => s + Number(a.advance_amount || 0), 0);
    const upcomingBalance = confirmed.reduce((s, a) => s + Number(a.balance_amount || 0), 0);
    return {
      confirmedCount: confirmed.length,
      convertedCount: converted.length,
      totalAdvance,
      upcomingBalance,
    };
  }, [advanceBookings]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      await tmsApi.createAdvanceBooking({
        customer_name: customerName,
        customer_mobile: customerMobile,
        booked_by: bookedBy,
        source_location: sourceLocation,
        destination,
        travel_date: travelDate,
        return_date: returnDate || travelDate,
        vehicle_preference: vehiclePref,
        trip_type: tripType,
        estimated_km: Number(estimatedKm) || 150,
        estimated_fare: Number(estimatedFare) || 0,
        advance_amount: Number(advanceAmount) || 0,
        payment_mode: paymentMode,
        received_by: receivedBy,
        notes,
      });
      await onRefresh();
      setShowCreate(false);
      setCustomerName('');
      setCustomerMobile('');
      setDestination('');
      setNotes('');
      setFeedback('Advance booking saved to Samriddhi Travels pipeline.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save advance booking.');
    } finally {
      setSaving(false);
    }
  };

  const openEditAdvanceBooking = (a: AdvanceBooking) => {
    setEditingId(a.id);
    setCustomerName(a.customer_name);
    setCustomerMobile(a.customer_mobile || '');
    setBookedBy(a.booked_by || 'Direct / Self');
    setSourceLocation(a.source_location);
    setDestination(a.destination);
    setTravelDate(a.travel_date);
    setReturnDate(a.return_date || a.travel_date);
    setVehiclePref(a.vehicle_preference);
    setTripType(a.trip_type as 'Round Trip' | 'One Way');
    setEstimatedKm(String(a.estimated_km || 150));
    setEstimatedFare(String(a.estimated_fare || 0));
    setAdvanceAmount(String(a.advance_amount || 0));
    setPaymentMode(a.payment_mode as PaymentMethod);
    setReceivedBy(a.received_by || '');
    setNotes(a.notes || '');
    setShowCreate(false);
    setFeedback('');
  };

  const handleUpdateAdvanceBooking = async (id: string) => {
    setSaving(true);
    setFeedback('');
    try {
      await tmsApi.updateAdvanceBooking(id, {
        customer_name: customerName,
        customer_mobile: customerMobile,
        booked_by: bookedBy,
        source_location: sourceLocation,
        destination,
        travel_date: travelDate,
        return_date: returnDate || travelDate,
        vehicle_preference: vehiclePref,
        trip_type: tripType,
        estimated_km: Number(estimatedKm) || 150,
        estimated_fare: Number(estimatedFare) || 0,
        advance_amount: Number(advanceAmount) || 0,
        payment_mode: paymentMode,
        received_by: receivedBy,
        notes,
      });
      await onRefresh();
      setFeedback('Advance booking updated successfully.');
      setEditingId(null);
      // reset form to create defaults
      setCustomerName('');
      setCustomerMobile('');
      setDestination('');
      setNotes('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update advance booking.');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (id: string) => {
    setBusyId(id);
    setFeedback('');
    try {
      const res = await tmsApi.convertAdvanceBooking(id);
      await onRefresh();
      setFeedback(
        res.booking_number
          ? `Converted into active Booking ${res.booking_number} & Scheduled Trip.`
          : 'Advance booking converted.'
      );
      onConvertedToBooking();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-amber-600" />
            Advance Bookings Pipeline (Sheet 3)
          </h2>
          <p className="text-xs text-slate-500">
            Track token advances, upcoming scheduled dates, and convert confirmed reservations into active trips.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
                  <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
          >
            <Plus className="w-3.5 h-3.5" />
            New Advance Booking
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Upcoming Confirmed</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {kpis.confirmedCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Token Advances</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatINR(kpis.totalAdvance)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Upcoming Balance Due</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatINR(kpis.upcomingBalance)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Converted to Trips</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {kpis.convertedCount}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200">
          {feedback}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2 text-xs">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search advance bookings"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ADV#, customer, destination, channel..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          aria-label="Filter advance booking status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Confirmed' | 'Converted' | 'Cancelled')}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Statuses ({advanceBookings.length})</option>
          <option value="Confirmed">Confirmed Upcoming</option>
          <option value="Converted">Converted to Trip</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      {/* Mobile Cards (< md) */}
      <div className="md:hidden space-y-3">
        {filtered.map((a) => (
          <div
            key={a.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono font-semibold text-slate-900 dark:text-white">
                  {a.advance_ref} · {formatINDate(a.travel_date)}
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                  {a.source_location} → {a.destination}
                </p>
                <p className="text-slate-500 truncate">
                  {a.customer_name} {a.customer_mobile ? `· ${formatIndianMobile(a.customer_mobile)}` : ''} · {a.booked_by}
                </p>
              </div>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  a.status === 'Confirmed'
                    ? 'text-amber-700 dark:text-amber-400'
                    : a.status === 'Converted'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500'
                }`}
              >
                {a.status}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono tabular-nums">
              <div>
                <p className="font-sans text-[10px] text-slate-500">Est. Fare</p>
                <p className="font-semibold">{formatINR(a.estimated_fare)}</p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-slate-500">Advance</p>
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">{formatINR(a.advance_amount)}</p>
              </div>
              <div>
                <p className="font-sans text-[10px] text-slate-500">Balance</p>
                <p className="font-semibold text-amber-700 dark:text-amber-400">{formatINR(a.balance_amount)}</p>
              </div>
            </div>

            {a.notes && <p className="text-[11px] text-slate-500">{a.notes}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              {a.status === 'Confirmed' && (
                <button
                  type="button"
                  disabled={busyId === a.id}
                  onClick={() => handleConvert(a.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                >
                  <ArrowRightCircle className="w-3.5 h-3.5" />
                  {busyId === a.id ? 'Converting...' : 'Convert to Booking'}
                </button>
              )}
              <button
                type="button"
                disabled={busyId === a.id || editingId !== null}
                onClick={(e) => {
                  e.stopPropagation();
                  openEditAdvanceBooking(a);
                }}
                aria-label={`Edit ${a.advance_ref}`}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-300"
              >
                {editingId === a.id ? (
                  <Check className="w-3 h-3 animate-spin" />
                ) : (
                  <Edit className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            No advance bookings match your filters.
          </div>
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">Ref &amp; Dates</th>
                <th className="py-3 px-4 font-semibold">Customer &amp; Channel</th>
                <th className="py-3 px-4 font-semibold">Route &amp; Vehicle</th>
                <th className="py-3 px-4 font-semibold text-right">Fare</th>
                <th className="py-3 px-4 font-semibold text-right">Advance</th>
                <th className="py-3 px-4 font-semibold text-right">Balance</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-mono font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span title={a.data_source === 'google_sheet' || a.data_source === 'excel_import' ? 'Imported from Google Sheet/Excel' : 'Created in system'}>
                        {a.data_source === 'google_sheet' || a.data_source === 'excel_import'
                          ? <FileSpreadsheet className="w-3 h-3 text-emerald-600" />
                          : <Monitor className="w-3 h-3 text-slate-400" />}
                      </span>
                      {a.advance_ref}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Travel: {formatINDate(a.travel_date)}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{a.customer_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {a.booked_by} {a.customer_mobile ? `· ${formatIndianMobile(a.customer_mobile)}` : ''}
                    </p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {a.source_location} → {a.destination}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {a.vehicle_preference} · {a.trip_type} · {a.estimated_km} km
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatINR(a.estimated_fare)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatINR(a.advance_amount)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                    {formatINR(a.balance_amount)}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        a.status === 'Confirmed'
                          ? 'text-amber-700 dark:text-amber-400'
                          : a.status === 'Converted'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {a.status}
                    </span>
                    <p className="text-[10px] text-slate-500">Via {a.received_by}</p>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {a.status === 'Confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => handleConvert(a.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                        >
                          <ArrowRightCircle className="w-3.5 h-3.5" />
                          Convert
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === a.id || editingId !== null}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditAdvanceBooking(a);
                        }}
                        aria-label={`Edit ${a.advance_ref}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-300"
                      >
                        {editingId === a.id ? (
                          <Check className="w-3 h-3 animate-spin" />
                        ) : (
                          <Edit className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No advance bookings found. Use &ldquo;New Advance Booking&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold">New Advance Booking</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close advance booking form"
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adv-cust" className="block font-medium mb-1">Customer Name *</label>
                <input
                  id="adv-cust"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-mob" className="block font-medium mb-1">Mobile Number</label>
                <input
                  id="adv-mob"
                  value={customerMobile}
                  onChange={(e) => setCustomerMobile(e.target.value)}
                  placeholder="9839xxxxxx"
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-src" className="block font-medium mb-1">Pickup / Source *</label>
                <input
                  id="adv-src"
                  required
                  value={sourceLocation}
                  onChange={(e) => setSourceLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-dest" className="block font-medium mb-1">Destination *</label>
                <input
                  id="adv-dest"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ayodhya / Lucknow / Kathmandu"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-tdate" className="block font-medium mb-1">Travel Date *</label>
                <input
                  id="adv-tdate"
                  type="date"
                  required
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-rdate" className="block font-medium mb-1">Return Date</label>
                <input
                  id="adv-rdate"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-veh" className="block font-medium mb-1">Vehicle</label>
                <select
                  id="adv-veh"
                  value={vehiclePref}
                  onChange={(e) => setVehiclePref(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Maruti Suzuki Ertiga VXi CNG">Maruti Suzuki Ertiga VXi CNG</option>
                  <option value="Hyundai i20 Sportz CNG">Hyundai i20 Sportz CNG</option>
                </select>
              </div>
              <div>
                <label htmlFor="adv-channel" className="block font-medium mb-1">Booked By / Channel</label>
                <input
                  id="adv-channel"
                  value={bookedBy}
                  onChange={(e) => setBookedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-type" className="block font-medium mb-1">Trip Type</label>
                <select
                  id="adv-type"
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as 'Round Trip' | 'One Way')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Round Trip">Round Trip (Both Side)</option>
                  <option value="One Way">One Way (Drop Only)</option>
                </select>
              </div>
              <div>
                <label htmlFor="adv-km" className="block font-medium mb-1">Est. KM</label>
                <input
                  id="adv-km"
                  type="number"
                  value={estimatedKm}
                  onChange={(e) => setEstimatedKm(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-fare" className="block font-medium mb-1">Estimated Fare (₹)</label>
                <input
                  id="adv-fare"
                  type="number"
                  value={estimatedFare}
                  onChange={(e) => setEstimatedFare(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-token" className="block font-medium mb-1">Advance Received (₹)</label>
                <input
                  id="adv-token"
                  type="number"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="adv-mode" className="block font-medium mb-1">Payment Mode</label>
                <select
                  id="adv-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label htmlFor="adv-recby" className="block font-medium mb-1">Received By</label>
                <input
                  id="adv-recby"
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="adv-notes" className="block font-medium mb-1">Notes</label>
              <input
                id="adv-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Pickup time, Baraat/Family details..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
              >
                {saving ? 'Saving...' : 'Save Advance Booking'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Advance Booking Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUpdateAdvanceBooking(editingId!);
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold">Edit Advance Booking</h3>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                aria-label="Close edit form"
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-adv-cust" className="block font-medium mb-1">Customer Name *</label>
                <input
                  id="edit-adv-cust"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-mob" className="block font-medium mb-1">Mobile Number</label>
                <input
                  id="edit-adv-mob"
                  value={customerMobile}
                  onChange={(e) => setCustomerMobile(e.target.value)}
                  placeholder="9839xxxxxx"
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-src" className="block font-medium mb-1">Pickup / Source *</label>
                <input
                  id="edit-adv-src"
                  required
                  value={sourceLocation}
                  onChange={(e) => setSourceLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-dest" className="block font-medium mb-1">Destination *</label>
                <input
                  id="edit-adv-dest"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ayodhya / Lucknow / Kathmandu"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-tdate" className="block font-medium mb-1">Travel Date *</label>
                <input
                  id="edit-adv-tdate"
                  type="date"
                  required
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-rdate" className="block font-medium mb-1">Return Date</label>
                <input
                  id="edit-adv-rdate"
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-veh" className="block font-medium mb-1">Vehicle</label>
                <select
                  id="edit-adv-veh"
                  value={vehiclePref}
                  onChange={(e) => setVehiclePref(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Maruti Suzuki Ertiga VXi CNG">Maruti Suzuki Ertiga VXi CNG</option>
                  <option value="Hyundai i20 Sportz CNG">Hyundai i20 Sportz CNG</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-adv-channel" className="block font-medium mb-1">Booked By / Channel</label>
                <input
                  id="edit-adv-channel"
                  value={bookedBy}
                  onChange={(e) => setBookedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-type" className="block font-medium mb-1">Trip Type</label>
                <select
                  id="edit-adv-type"
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as 'Round Trip' | 'One Way')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Round Trip">Round Trip (Both Side)</option>
                  <option value="One Way">One Way (Drop Only)</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-adv-km" className="block font-medium mb-1">Est. KM</label>
                <input
                  id="edit-adv-km"
                  type="number"
                  value={estimatedKm}
                  onChange={(e) => setEstimatedKm(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-fare" className="block font-medium mb-1">Estimated Fare (₹)</label>
                <input
                  id="edit-adv-fare"
                  type="number"
                  value={estimatedFare}
                  onChange={(e) => setEstimatedFare(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-token" className="block font-medium mb-1">Advance Received (₹)</label>
                <input
                  id="edit-adv-token"
                  type="number"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="edit-adv-mode" className="block font-medium mb-1">Payment Mode</label>
                <select
                  id="edit-adv-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label htmlFor="edit-adv-recby" className="block font-medium mb-1">Received By</label>
                <input
                  id="edit-adv-recby"
                  value={receivedBy}
                  onChange={(e) => setReceivedBy(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-adv-notes" className="block font-medium mb-1">Notes</label>
              <input
                id="edit-adv-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Pickup time, Baraat/Family details..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
              >
                {saving ? 'Updating...' : 'Update Advance Booking'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
