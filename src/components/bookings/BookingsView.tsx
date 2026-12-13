import React, { useMemo, useState } from 'react';
import {
  Archive,
  FileText,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type {
  AgencySettings,
  Booking,
  BookingCategory,
  BookingStatus,
  Customer,
  Driver,
  PricingMode,
  Vehicle,
} from '../../types/tms';
import {
  calculateBookingPricing,
  computeTripDays,
  detectScheduleConflict,
  extractBookingChannel,
  filterBookingsList,
} from '../../utils/calculations';
import { buildWhatsAppShareUrl, formatDuration, formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface BookingsViewProps {
  agency: AgencySettings;
  bookings: Booking[];
  customers: Customer[];
  vehicles: Vehicle[];
  drivers: Driver[];
  prefillCustomer?: Customer | null;
  autoOpenModal?: boolean;
  onConsumeAutoOpen?: () => void;
  onRefresh: () => Promise<void>;
  onOpenDocument: (booking: Booking, type: 'quotation' | 'invoice') => void;
  onConvertedToTrip: () => void;
  canArchive?: boolean;
}

const BOOKING_CATEGORIES: BookingCategory[] = [
  'One Way',
  'Round Trip',
  'Local Rental',
  'Outstation',
  'Airport Transfer',
  'Railway Station Transfer',
  'Corporate Booking',
  'Custom Tour Package',
];

const BOOKING_STATUSES: BookingStatus[] = [
  'Enquiry',
  'Quotation Sent',
  'Confirmed',
  'Vehicle Assigned',
  'Driver Assigned',
  'Ongoing',
  'Completed',
  'Cancelled',
];

const VEHICLE_CATEGORIES = [
  'Hatchback',
  'Sedan',
  'SUV',
  'MUV',
  'Innova',
  '17-Seater Traveller',
  '25-Seater Traveller',
  'Force Urbania',
  'Bus',
  'Other',
];

export const BookingsView: React.FC<BookingsViewProps> = ({
  agency,
  bookings,
  customers,
  vehicles,
  drivers,
  prefillCustomer,
  autoOpenModal,
  onConsumeAutoOpen,
  onRefresh,
  onOpenDocument,
  onConvertedToTrip,
  canArchive = false,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [monthFilter, setMonthFilter] = useState<string>('All');
  const [channelFilter, setChannelFilter] = useState<string>('All');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [optimisticStatuses, setOptimisticStatuses] = useState<Record<string, BookingStatus>>({});
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;
  const [modalOpen, setModalOpen] = useState(Boolean(autoOpenModal));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  const [form, setForm] = useState(() => ({
    customer_id: prefillCustomer?.id || '',
    customer_name: prefillCustomer?.full_name || '',
    mobile: prefillCustomer?.mobile || '',
    whatsapp: prefillCustomer?.whatsapp || '',
    email: prefillCustomer?.email || '',
    pickup_location: 'Gonda',
    destination: '',
    stopsText: '',
    journey_start_date: today,
    journey_start_time: '08:00',
    journey_end_date: today,
    journey_end_time: '20:00',
    is_return_journey: true,
    vehicle_category: 'MUV',
    assigned_vehicle_id: '',
    assigned_driver_id: '',
    passengers: 5,
    estimated_distance_km: 240,
    estimated_duration_mins: 300,
    booking_type: 'Round Trip' as BookingCategory,
    pricing_mode: 'per_km' as PricingMode,
    per_km_rate: 13,
    min_km_per_day: agency.default_min_km_per_day || 250,
    fixed_package_amount: 0,
    driver_allowance: 600,
    toll_amount: 0,
    parking_amount: 0,
    state_tax_amount: 0,
    extra_charges: 0,
    discount_amount: 0,
    gst_rate: agency.default_gst_rate ?? 0,
    advance_amount: 0,
    status: 'Confirmed' as BookingStatus,
    special_instructions: '',
  }));

  React.useEffect(() => {
    if (autoOpenModal) {
      openCreateModal(prefillCustomer || null);
      onConsumeAutoOpen?.();
    }
  }, [autoOpenModal, prefillCustomer]);

  const openCreateModal = (cust: Customer | null = null) => {
    setEditingId(null);
    setError('');
    setForm({
      customer_id: cust?.id || '',
      customer_name: cust?.full_name || '',
      mobile: cust?.mobile || '',
      whatsapp: cust?.whatsapp || cust?.mobile || '',
      email: cust?.email || '',
      pickup_location: 'Gonda',
      destination: '',
      stopsText: '',
      journey_start_date: today,
      journey_start_time: '08:00',
      journey_end_date: today,
      journey_end_time: '20:00',
      is_return_journey: true,
      vehicle_category: 'MUV',
      assigned_vehicle_id: '',
      assigned_driver_id: '',
      passengers: 5,
      estimated_distance_km: 240,
      estimated_duration_mins: 300,
      booking_type: 'Round Trip',
      pricing_mode: 'per_km',
      per_km_rate: 13,
      min_km_per_day: agency.default_min_km_per_day || 250,
      fixed_package_amount: 0,
      driver_allowance: 600,
      toll_amount: 0,
      parking_amount: 0,
      state_tax_amount: 0,
      extra_charges: 0,
      discount_amount: 0,
      gst_rate: agency.default_gst_rate ?? 0,
      advance_amount: 0,
      status: 'Confirmed',
      special_instructions: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (b: Booking) => {
    setEditingId(b.id);
    setError('');
    setForm({
      customer_id: b.customer_id,
      customer_name: b.customer_name,
      mobile: b.mobile,
      whatsapp: b.whatsapp,
      email: b.email,
      pickup_location: b.pickup_location,
      destination: b.destination,
      stopsText: (b.stops || []).map((s) => s.location).join(', '),
      journey_start_date: b.journey_start_date,
      journey_start_time: b.journey_start_time,
      journey_end_date: b.journey_end_date,
      journey_end_time: b.journey_end_time,
      is_return_journey: b.is_return_journey,
      vehicle_category: b.vehicle_category,
      assigned_vehicle_id: b.assigned_vehicle_id || '',
      assigned_driver_id: b.assigned_driver_id || '',
      passengers: b.passengers,
      estimated_distance_km: b.estimated_distance_km,
      estimated_duration_mins: b.estimated_duration_mins,
      booking_type: b.booking_type,
      pricing_mode: b.pricing_mode,
      per_km_rate: b.per_km_rate,
      min_km_per_day: b.min_km_per_day,
      fixed_package_amount: b.fixed_package_amount,
      driver_allowance: b.driver_allowance,
      toll_amount: b.toll_amount,
      parking_amount: b.parking_amount,
      state_tax_amount: b.state_tax_amount,
      extra_charges: b.extra_charges,
      discount_amount: b.discount_amount,
      gst_rate: b.gst_rate,
      advance_amount: b.advance_amount,
      status: b.status,
      special_instructions: b.special_instructions,
    });
    setModalOpen(true);
  };

  const tripDays = computeTripDays(form.journey_start_date, form.journey_end_date);
  const pricing = calculateBookingPricing({
    pricingMode: form.pricing_mode,
    estimatedDistanceKm: form.estimated_distance_km,
    tripDays,
    perKmRate: form.per_km_rate,
    minKmPerDay: form.min_km_per_day,
    fixedPackageAmount: form.fixed_package_amount,
    driverAllowance: form.driver_allowance,
    tollAmount: form.toll_amount,
    parkingAmount: form.parking_amount,
    stateTaxAmount: form.state_tax_amount,
    extraCharges: form.extra_charges,
    discountAmount: form.discount_amount,
    gstRate: form.gst_rate,
    advanceAmount: form.advance_amount,
  });

  const liveConflict = useMemo(
    () =>
      detectScheduleConflict(
        {
          id: editingId || undefined,
          startDate: form.journey_start_date,
          startTime: form.journey_start_time,
          endDate: form.journey_end_date,
          endTime: form.journey_end_time,
          vehicleId: form.assigned_vehicle_id || null,
          driverId: form.assigned_driver_id || null,
        },
        bookings
      ),
    [
      editingId,
      form.journey_start_date,
      form.journey_start_time,
      form.journey_end_date,
      form.journey_end_time,
      form.assigned_vehicle_id,
      form.assigned_driver_id,
      bookings,
    ]
  );

  const handleEstimateRoute = async () => {
    if (!form.pickup_location.trim() || !form.destination.trim()) {
      setError('Enter both Pickup Location and Destination to estimate distance.');
      return;
    }
    setError('');
    setEstimating(true);
    try {
      const stopNames = form.stopsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const places = [form.pickup_location.trim(), ...stopNames, form.destination.trim()];
      const route = await tmsApi.computeRoute(places);
      const multiplier = form.is_return_journey ? 2 : 1;
      setForm((f) => ({
        ...f,
        estimated_distance_km: route.distanceKm * multiplier,
        estimated_duration_mins: route.durationMins * multiplier,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to estimate route.');
    } finally {
      setEstimating(false);
    }
  };

  const handleSelectExistingCustomer = (customerId: string) => {
    const c = customers.find((x) => x.id === customerId);
    if (!c) {
      setForm((f) => ({ ...f, customer_id: '' }));
      return;
    }
    setForm((f) => ({
      ...f,
      customer_id: c.id,
      customer_name: c.full_name,
      mobile: c.mobile,
      whatsapp: c.whatsapp || c.mobile,
      email: c.email,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const stops = form.stopsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((location, idx) => ({ sequence: idx + 1, location }));

      const payload = {
        ...form,
        stops,
        assigned_vehicle_id: form.assigned_vehicle_id || null,
        assigned_driver_id: form.assigned_driver_id || null,
        gst_amount: pricing.gstAmount,
        total_amount: pricing.totalAmount,
      };

      if (editingId) {
        setPinnedIds((prev) => (prev.includes(editingId) ? prev : [...prev, editingId]));
        await tmsApi.updateBooking(editingId, payload);
        setFeedback('Booking updated successfully.');
      } else {
        await tmsApi.createBooking(payload);
        setFeedback('Booking created and synced to database.');
      }
      await onRefresh();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save booking.');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (booking: Booking) => {
    if (!canArchive) return;
    if (!window.confirm('Are you sure you want to archive this booking?')) return;
    setArchivingId(booking.id);
    setArchiveError('');
    try {
      await tmsApi.archiveBooking(booking.id);
      await onRefresh();
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Failed to archive booking.');
    } finally {
      setArchivingId(null);
    }
  };

  const handleStatusChange = async (b: Booking, nextStatus: BookingStatus) => {
    setPinnedIds((prev) => (prev.includes(b.id) ? prev : [...prev, b.id]));
    setOptimisticStatuses((prev) => ({ ...prev, [b.id]: nextStatus }));
    setUpdatingStatusId(b.id);
    try {
      await tmsApi.updateBooking(b.id, { status: nextStatus });
      setFeedback(`${b.booking_number} status changed to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setOptimisticStatuses((prev) => {
        const next = { ...prev };
        delete next[b.id];
        return next;
      });
      setUpdatingStatusId((curr) => (curr === b.id ? null : curr));
    }
  };

  const handleConvertToTrip = async (b: Booking) => {
    try {
      await tmsApi.convertBookingToTrip(b.id);
      await onRefresh();
      onConvertedToTrip();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not convert booking to trip.');
    }
  };

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookings) {
      if (b.journey_start_date) set.add(b.journey_start_date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [bookings]);

  const channelOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      const ch = extractBookingChannel(b.special_instructions);
      counts.set(ch, (counts.get(ch) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([ch]) => ch);
  }, [bookings]);

  const filteredBookings = useMemo(
    () =>
      filterBookingsList(bookings, {
        search,
        statusFilter,
        monthFilter,
        channelFilter,
        pendingOnly,
        pinnedIds,
      }),
    [bookings, search, statusFilter, monthFilter, channelFilter, pendingOnly, pinnedIds]
  );

  React.useEffect(() => {
    setPage(1);
  }, [search, statusFilter, monthFilter, channelFilter, pendingOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredBookings.length / PAGE_SIZE));
  const pagedBookings = useMemo(
    () => filteredBookings.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredBookings, page]
  );

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search booking ID, customer, route, channel..."
              aria-label="Search bookings"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter bookings by month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <option value="All">All Months</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter bookings by channel"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <option value="All">All Channels</option>
              {channelOptions.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter bookings by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPinnedIds([]);
              }}
              className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              <option value="All">All Statuses ({bookings.length})</option>
              {BOOKING_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setPendingOnly((p) => !p)}
              className={`px-2.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                pendingOnly
                  ? 'border-[var(--st-primary)] bg-amber-50 dark:bg-amber-950/40 text-[var(--st-primary-hover)] dark:text-amber-300'
                  : 'border-amber-900/15 dark:border-slate-800 bg-white dark:bg-slate-900 text-[var(--st-secondary)] dark:text-slate-300'
              }`}
            >
              Pending Dues Only
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Create Booking
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} aria-label="Dismiss notice">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {archiveError && (
        <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center justify-between">
          <span>{archiveError}</span>
          <button type="button" onClick={() => setArchiveError('')} aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Mobile Responsive Booking Cards */}
      <div className="md:hidden space-y-3">
        {pagedBookings.map((b) => {
          const veh = b.assigned_vehicle_id ? vehicleMap.get(b.assigned_vehicle_id) : null;
          const drv = b.assigned_driver_id ? driverMap.get(b.assigned_driver_id) : null;
          const channel = extractBookingChannel(b.special_instructions);
          const displayStatus = optimisticStatuses[b.id] ?? b.status;
          const waText = `*${agency.agency_name} — Booking ${b.booking_number}*\nCustomer: ${b.customer_name}\nRoute: ${b.pickup_location} to ${b.destination}\nDates: ${formatINDate(b.journey_start_date)} ${b.journey_start_time} to ${formatINDate(b.journey_end_date)}\nVehicle: ${veh ? `${veh.vehicle_name} (${veh.registration_number})` : b.vehicle_category}\nDriver: ${drv ? drv.full_name : 'To be assigned'}\nTotal: ${formatINR(b.total_amount)} | Balance: ${formatINR(b.remaining_balance)}`;
          return (
            <div
              key={b.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900 dark:text-white">
                    {b.booking_number} · {channel}
                  </p>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white truncate mt-0.5">
                    {b.customer_name}
                  </p>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <p className="font-bold text-sm text-slate-900 dark:text-white">
                    {formatINR(b.total_amount)}
                  </p>
                  <p className={b.remaining_balance > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                    {b.remaining_balance > 0 ? `Due ${formatINR(b.remaining_balance)}` : 'Paid'}
                  </p>
                </div>
              </div>
              <div className="space-y-1 text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                <p className="font-medium text-slate-900 dark:text-white">
                  {b.pickup_location} → {b.destination}
                </p>
                <p className="font-mono tabular-nums text-slate-500">
                  {formatINDate(b.journey_start_date)} · {b.booking_type} · {b.estimated_distance_km} km
                </p>
                <p className="text-slate-500">
                  {veh ? veh.vehicle_name : b.vehicle_category} · Driver: {drv ? drv.full_name : 'Pending'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <select
                  aria-label={`Change status for ${b.booking_number}`}
                  value={displayStatus}
                  disabled={updatingStatusId === b.id}
                  onChange={(e) => handleStatusChange(b, e.target.value as BookingStatus)}
                  className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                >
                  {BOOKING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(b)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    Edit
                  </button>
                  {canArchive && !b.is_archived && (
                    <button
                      type="button"
                      onClick={() => handleArchive(b)}
                      disabled={archivingId === b.id}
                      className="px-2.5 py-1 rounded border border-red-200 dark:border-red-800 font-medium text-red-600 dark:text-red-400"
                    >
                      {archivingId === b.id ? (
                        <Archive className="w-3 h-3 animate-spin" />
                      ) : (
                        <Archive className="w-3 h-3" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleConvertToTrip(b)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <Navigation className="w-3 h-3" /> Trip
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDocument(
                        b,
                        b.status === 'Enquiry' || b.status === 'Quotation Sent' ? 'quotation' : 'invoice'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium"
                  >
                    <FileText className="w-3 h-3" /> PDF
                  </button>
                  <a
                    href={buildWhatsAppShareUrl(b.whatsapp || b.mobile, waText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Share ${b.booking_number} via WhatsApp`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400"
                  >
                    <MessageCircle className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          );
        })}
        {pagedBookings.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            No bookings match your current filter.
          </div>
        )}
      </div>

      {/* Desktop Bookings Table */}
      <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Booking & Customer</th>
                <th className="px-4 py-3 font-medium">Route & Schedule</th>
                <th className="px-4 py-3 font-medium">Fleet Assignment</th>
                <th className="px-4 py-3 font-medium text-right">Total / Balance</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pagedBookings.map((b) => {
                const veh = b.assigned_vehicle_id ? vehicleMap.get(b.assigned_vehicle_id) : null;
                const drv = b.assigned_driver_id ? driverMap.get(b.assigned_driver_id) : null;
                const channel = extractBookingChannel(b.special_instructions);
                const displayStatus = optimisticStatuses[b.id] ?? b.status;
                const waText = `*${agency.agency_name} — Booking ${b.booking_number}*\nCustomer: ${b.customer_name}\nRoute: ${b.pickup_location} to ${b.destination}\nDates: ${formatINDate(b.journey_start_date)} ${b.journey_start_time} to ${formatINDate(b.journey_end_date)}\nVehicle: ${veh ? `${veh.vehicle_name} (${veh.registration_number})` : b.vehicle_category}\nDriver: ${drv ? `${drv.full_name} (${drv.mobile})` : 'To be assigned'}\nTotal: ${formatINR(b.total_amount)} | Balance: ${formatINR(b.remaining_balance)}`;

                return (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 align-top">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white">
                        {b.booking_number} <span className="font-sans font-normal text-slate-500">· {channel}</span>
                      </p>
                      <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                        {b.customer_name}
                      </p>
                      {b.mobile && <p className="text-slate-500 font-mono">{formatIndianMobile(b.mobile)}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {b.pickup_location} → {b.destination}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {b.booking_type} · {b.estimated_distance_km} km · {formatDuration(b.estimated_duration_mins)}
                      </p>
                      <p className="text-slate-500 font-mono tabular-nums mt-0.5">
                        {formatINDate(b.journey_start_date)} {b.journey_start_time} – {formatINDate(b.journey_end_date)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {veh ? `${veh.vehicle_name}` : `${b.vehicle_category} (Unassigned)`}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        Driver: {drv ? drv.full_name : 'Pending'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <p className="font-semibold text-slate-900 dark:text-white">{formatINR(b.total_amount)}</p>
                      <p className={b.remaining_balance > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                        Due {formatINR(b.remaining_balance)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Change status for ${b.booking_number}`}
                        value={displayStatus}
                        disabled={updatingStatusId === b.id}
                        onChange={(e) => handleStatusChange(b, e.target.value as BookingStatus)}
                        className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
                      >
                        {BOOKING_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(b)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                        >
                          Edit
                        </button>
                        {canArchive && !b.is_archived && (
                          <button
                            type="button"
                            onClick={() => handleArchive(b)}
                            disabled={archivingId === b.id}
                            className="px-2.5 py-1 rounded border border-red-200 dark:border-red-800 font-medium text-red-600 dark:text-red-400"
                          >
                            {archivingId === b.id ? (
                              <Archive className="w-3 h-3 animate-spin" />
                            ) : (
                              <Archive className="w-3 h-3" />
                            )}
                          </button>
                        )}
                        {b.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleConvertToTrip(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                            title="Open or create Trip with Leaflet map"
                          >
                            <Navigation className="w-3 h-3" /> Trip
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDocument(
                              b,
                              b.status === 'Enquiry' || b.status === 'Quotation Sent' ? 'quotation' : 'invoice'
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                          title="Generate PDF Quotation / Invoice"
                        >
                          <FileText className="w-3 h-3" /> PDF
                        </button>
                        <a
                          href={buildWhatsAppShareUrl(b.whatsapp || b.mobile, waText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Share ${b.booking_number} via WhatsApp`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          <MessageCircle className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pagedBookings.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No bookings found. Click &quot;Create Booking&quot; to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      {filteredBookings.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredBookings.length)} of{' '}
            {filteredBookings.length} bookings
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="font-mono tabular-nums">
              Page {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Create / Edit Booking Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Edit Booking & Assignment' : 'Create New Travel Booking'}
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time overlap conflict guard & automatic INR/GST pricing
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close booking modal"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-6 text-xs">
              {error && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              {(liveConflict.hasVehicleConflict || liveConflict.hasDriverConflict) && (
                <div role="alert" className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                  Schedule Conflict Detected: Selected{' '}
                  {liveConflict.hasVehicleConflict && liveConflict.hasDriverConflict
                    ? 'vehicle and driver are'
                    : liveConflict.hasVehicleConflict
                    ? 'vehicle is'
                    : 'driver is'}{' '}
                  already assigned to overlapping booking <strong>{liveConflict.conflictBookingNo}</strong>.
                </div>
              )}

              {/* Customer Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2 lg:col-span-4">
                  <label htmlFor="bk-existing-cust" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Select Repeat Customer (Optional)
                  </label>
                  <select
                    id="bk-existing-cust"
                    value={form.customer_id}
                    onChange={(e) => handleSelectExistingCustomer(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">— Enter new customer below —</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name} ({c.mobile}) {c.company_name ? `· ${c.company_name}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bk-cust-name" className="block font-medium mb-1">Customer Name *</label>
                  <input
                    id="bk-cust-name"
                    required
                    value={form.customer_name}
                    onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="bk-mobile" className="block font-medium mb-1">Mobile Number *</label>
                  <input
                    id="bk-mobile"
                    required
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value, whatsapp: form.whatsapp || e.target.value })}
                    placeholder="9876543210"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="bk-whatsapp" className="block font-medium mb-1">WhatsApp Number</label>
                  <input
                    id="bk-whatsapp"
                    value={form.whatsapp}
                    onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="bk-email" className="block font-medium mb-1">Email</label>
                  <input
                    id="bk-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              {/* Journey & OpenStreetMap Route Section */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 dark:text-white">Journey & Route Details</h3>
                  <button
                    type="button"
                    disabled={estimating}
                    onClick={handleEstimateRoute}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {estimating ? 'Calculating via OSRM...' : 'Auto-Calculate Distance (OSM)'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="bk-pickup" className="block font-medium mb-1">Pickup Location *</label>
                    <input
                      id="bk-pickup"
                      required
                      value={form.pickup_location}
                      onChange={(e) => setForm({ ...form, pickup_location: e.target.value })}
                      placeholder="e.g. Jaipur"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-dest" className="block font-medium mb-1">Destination *</label>
                    <input
                      id="bk-dest"
                      required
                      value={form.destination}
                      onChange={(e) => setForm({ ...form, destination: e.target.value })}
                      placeholder="e.g. Udaipur"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-stops" className="block font-medium mb-1">Intermediate Stops (comma separated)</label>
                    <input
                      id="bk-stops"
                      value={form.stopsText}
                      onChange={(e) => setForm({ ...form, stopsText: e.target.value })}
                      placeholder="Ajmer, Pushkar"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="bk-start-date" className="block font-medium mb-1">Start Date *</label>
                    <input
                      id="bk-start-date"
                      type="date"
                      required
                      value={form.journey_start_date}
                      onChange={(e) => setForm({ ...form, journey_start_date: e.target.value, journey_end_date: form.journey_end_date < e.target.value ? e.target.value : form.journey_end_date })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-start-time" className="block font-medium mb-1">Start Time</label>
                    <input
                      id="bk-start-time"
                      type="time"
                      value={form.journey_start_time}
                      onChange={(e) => setForm({ ...form, journey_start_time: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-end-date" className="block font-medium mb-1">End Date *</label>
                    <input
                      id="bk-end-date"
                      type="date"
                      required
                      value={form.journey_end_date}
                      onChange={(e) => setForm({ ...form, journey_end_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-end-time" className="block font-medium mb-1">End Time</label>
                    <input
                      id="bk-end-time"
                      type="time"
                      value={form.journey_end_time}
                      onChange={(e) => setForm({ ...form, journey_end_time: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="bk-type" className="block font-medium mb-1">Booking Category</label>
                    <select
                      id="bk-type"
                      value={form.booking_type}
                      onChange={(e) => setForm({ ...form, booking_type: e.target.value as BookingCategory })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {BOOKING_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bk-veh-cat" className="block font-medium mb-1">Vehicle Category</label>
                    <select
                      id="bk-veh-cat"
                      value={form.vehicle_category}
                      onChange={(e) => setForm({ ...form, vehicle_category: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {VEHICLE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bk-vehicle" className="block font-medium mb-1">Assign Vehicle</label>
                    <select
                      id="bk-vehicle"
                      value={form.assigned_vehicle_id}
                      onChange={(e) => {
                        const v = vehicles.find((x) => x.id === e.target.value);
                        setForm({
                          ...form,
                          assigned_vehicle_id: e.target.value,
                          per_km_rate: v ? v.default_per_km_rate : form.per_km_rate,
                          vehicle_category: v ? v.category : form.vehicle_category,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">Unassigned</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.vehicle_name} ({v.registration_number})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="bk-driver" className="block font-medium mb-1">Assign Driver</label>
                    <select
                      id="bk-driver"
                      value={form.assigned_driver_id}
                      onChange={(e) => setForm({ ...form, assigned_driver_id: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">Unassigned</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.full_name} ({d.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Pricing Section */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900 dark:text-white">
                    Pricing & GST Breakdown ({tripDays} day{tripDays > 1 ? 's' : ''})
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, pricing_mode: 'per_km' })}
                      className={`px-3 py-1 rounded-md font-medium ${
                        form.pricing_mode === 'per_km'
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Per KM Rate
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, pricing_mode: 'fixed_package' })}
                      className={`px-3 py-1 rounded-md font-medium ${
                        form.pricing_mode === 'fixed_package'
                          ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                          : 'border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Fixed Package
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="bk-est-km" className="block font-medium mb-1">Est. Distance (KM)</label>
                    <input
                      id="bk-est-km"
                      type="number"
                      min={0}
                      value={form.estimated_distance_km}
                      onChange={(e) => setForm({ ...form, estimated_distance_km: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  {form.pricing_mode === 'per_km' ? (
                    <>
                      <div>
                        <label htmlFor="bk-rate" className="block font-medium mb-1">Rate / KM (₹)</label>
                        <input
                          id="bk-rate"
                          type="number"
                          min={0}
                          value={form.per_km_rate}
                          onChange={(e) => setForm({ ...form, per_km_rate: Number(e.target.value) })}
                          className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="bk-min-km" className="block font-medium mb-1">Min KM / Day</label>
                        <input
                          id="bk-min-km"
                          type="number"
                          min={0}
                          value={form.min_km_per_day}
                          onChange={(e) => setForm({ ...form, min_km_per_day: Number(e.target.value) })}
                          className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <label htmlFor="bk-pkg" className="block font-medium mb-1">Fixed Package Amount (₹)</label>
                      <input
                        id="bk-pkg"
                        type="number"
                        min={0}
                        value={form.fixed_package_amount}
                        onChange={(e) => setForm({ ...form, fixed_package_amount: Number(e.target.value) })}
                        className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="bk-allowance" className="block font-medium mb-1">Driver Allowance (₹)</label>
                    <input
                      id="bk-allowance"
                      type="number"
                      min={0}
                      value={form.driver_allowance}
                      onChange={(e) => setForm({ ...form, driver_allowance: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-toll" className="block font-medium mb-1">Toll (₹)</label>
                    <input
                      id="bk-toll"
                      type="number"
                      min={0}
                      value={form.toll_amount}
                      onChange={(e) => setForm({ ...form, toll_amount: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-parking" className="block font-medium mb-1">Parking (₹)</label>
                    <input
                      id="bk-parking"
                      type="number"
                      min={0}
                      value={form.parking_amount}
                      onChange={(e) => setForm({ ...form, parking_amount: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-tax" className="block font-medium mb-1">State Tax (₹)</label>
                    <input
                      id="bk-tax"
                      type="number"
                      min={0}
                      value={form.state_tax_amount}
                      onChange={(e) => setForm({ ...form, state_tax_amount: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-discount" className="block font-medium mb-1">Discount (₹)</label>
                    <input
                      id="bk-discount"
                      type="number"
                      min={0}
                      value={form.discount_amount}
                      onChange={(e) => setForm({ ...form, discount_amount: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="bk-gst" className="block font-medium mb-1">GST %</label>
                    <input
                      id="bk-gst"
                      type="number"
                      min={0}
                      max={28}
                      value={form.gst_rate}
                      onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}
                      className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  {!editingId && (
                    <div>
                      <label htmlFor="bk-advance" className="block font-medium mb-1">Advance Received (₹)</label>
                      <input
                        id="bk-advance"
                        type="number"
                        min={0}
                        value={form.advance_amount}
                        onChange={(e) => setForm({ ...form, advance_amount: Number(e.target.value) })}
                        className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label htmlFor="bk-notes" className="block font-medium mb-1">Special Instructions</label>
                    <input
                      id="bk-notes"
                      value={form.special_instructions}
                      onChange={(e) => setForm({ ...form, special_instructions: e.target.value })}
                      placeholder="Flight number, pickup landmark, luggage notes..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                {/* Live Summary Bar */}
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-4 font-mono tabular-nums">
                  <span>Billable: {pricing.billableKm} km</span>
                  <span>Subtotal: {formatINR(pricing.taxableSubtotal)}</span>
                  <span>GST ({form.gst_rate}%): {formatINR(pricing.gstAmount)}</span>
                  <span className="font-bold text-sm text-slate-900 dark:text-white">
                    Total: {formatINR(pricing.totalAmount)}
                  </span>
                  <span className="text-amber-700 dark:text-amber-400 font-semibold">
                    Balance: {formatINR(pricing.remainingBalance)}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
