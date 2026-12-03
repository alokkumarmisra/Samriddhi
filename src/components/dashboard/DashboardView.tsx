import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CalendarPlus,
  FileText,
  Navigation,
  Receipt,
  UserPlus,
} from 'lucide-react';
import type {
  Booking,
  Driver,
  DriverPayment,
  Expense,
  NavSection,
  NotificationItem,
  Trip,
  Vehicle,
} from '../../types/tms';
import { calculateFinancialSummary } from '../../utils/calculations';
import { formatINDate, formatINR } from '../../utils/formatters';

interface DashboardViewProps {
  bookings: Booking[];
  trips: Trip[];
  vehicles: Vehicle[];
  drivers: Driver[];
  expenses: Expense[];
  driverPayments: DriverPayment[];
  notifications: NotificationItem[];
  onNavigate: (section: NavSection) => void;
  onQuickAction: (action: 'booking' | 'customer' | 'expense' | 'trip' | 'quotation') => void;
}

type DateFilterKey =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'week'
  | 'month'
  | 'last_month'
  | 'year'
  | 'custom';

const STATUS_COLORS: Record<string, string> = {
  Completed: '#0F4C5C',
  Ongoing: '#D95D14',
  Confirmed: '#0B3948',
  'Driver Assigned': '#1D6B7E',
  'Vehicle Assigned': '#E07A16',
  'Quotation Sent': '#64748b',
  Enquiry: '#F59E0B',
  Cancelled: '#dc2626',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  bookings,
  trips,
  vehicles,
  drivers,
  expenses,
  driverPayments,
  notifications,
  onNavigate,
  onQuickAction,
}) => {
  const [dateFilter, setDateFilter] = useState<DateFilterKey>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const today = new Date().toISOString().slice(0, 10);

  const dateMatches = (isoDate: string) => {
    if (!isoDate || dateFilter === 'all') return true;
    const d = isoDate.slice(0, 10);
    const now = new Date();
    const t = new Date(`${d}T00:00:00`);

    if (dateFilter === 'today') return d === today;
    if (dateFilter === 'yesterday') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return d === y.toISOString().slice(0, 10);
    }
    if (dateFilter === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 7);
      return t >= weekAgo;
    }
    if (dateFilter === 'month') {
      return t.getMonth() === now.getMonth() && t.getFullYear() === now.getFullYear();
    }
    if (dateFilter === 'last_month') {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return t.getMonth() === lm.getMonth() && t.getFullYear() === lm.getFullYear();
    }
    if (dateFilter === 'year') {
      return t.getFullYear() === now.getFullYear();
    }
    if (dateFilter === 'custom') {
      if (customStart && d < customStart) return false;
      if (customEnd && d > customEnd) return false;
      return true;
    }
    return true;
  };

  const filteredBookings = useMemo(
    () => bookings.filter((b) => dateMatches(b.journey_start_date)),
    [bookings, dateFilter, customStart, customEnd]
  );

  const filteredExpenses = useMemo(
    () => expenses.filter((e) => dateMatches(e.expense_date)),
    [expenses, dateFilter, customStart, customEnd]
  );

  const filteredDriverPayments = useMemo(
    () => driverPayments.filter((p) => dateMatches(p.payment_date)),
    [driverPayments, dateFilter, customStart, customEnd]
  );

  const financials = useMemo(
    () => calculateFinancialSummary(filteredBookings, filteredExpenses, filteredDriverPayments),
    [filteredBookings, filteredExpenses, filteredDriverPayments]
  );

  const todaysBookings = bookings.filter((b) => b.journey_start_date === today).length;
  const upcomingTrips = bookings.filter(
    (b) => b.journey_start_date > today && b.status !== 'Cancelled' && b.status !== 'Completed'
  ).length;
  const completedTrips = filteredBookings.filter((b) => b.status === 'Completed').length;
  const cancelledTrips = filteredBookings.filter((b) => b.status === 'Cancelled').length;
  const availableVehicles = vehicles.filter((v) => v.status === 'Available').length;
  const activeVehicles = vehicles.filter((v) => v.status === 'On Trip').length;
  const activeDrivers = drivers.filter((d) => d.status !== 'Inactive').length;

  // Driver pending dues estimate = completed/started trip allowances & per-trip fees - disbursed
  const totalDriverEarned = useMemo(() => {
    return trips
      .filter((t) => t.status !== 'Cancelled')
      .reduce((sum, t) => sum + (Number(t.driver_allowance) || 0), 0);
  }, [trips]);
  const pendingDriverPayments = Math.max(0, totalDriverEarned - financials.totalDriverDisbursed);

  // Chart 1: Monthly Revenue vs Expenses vs Profit (derived strictly from DB rows)
  const monthlySeries = useMemo(() => {
    const map = new Map<string, { month: string; Revenue: number; Expenses: number; Profit: number }>();
    const getKey = (iso: string) => (iso ? iso.slice(0, 7) : today.slice(0, 7));

    for (const b of filteredBookings) {
      if (b.status === 'Cancelled' || b.status === 'Enquiry' || b.status === 'Quotation Sent') continue;
      const k = getKey(b.journey_start_date);
      const cur = map.get(k) || { month: k, Revenue: 0, Expenses: 0, Profit: 0 };
      cur.Revenue += Number(b.total_amount) || 0;
      map.set(k, cur);
    }
    for (const e of filteredExpenses) {
      const k = getKey(e.expense_date);
      const cur = map.get(k) || { month: k, Revenue: 0, Expenses: 0, Profit: 0 };
      cur.Expenses += Number(e.amount) || 0;
      map.set(k, cur);
    }
    const formatMonthLabel = (ym: string) => {
      const [y, m] = ym.split('-');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const idx = Number(m) - 1;
      if (!y || Number.isNaN(idx) || idx < 0 || idx > 11) return ym;
      return `${months[idx]} '${y.slice(2)}`;
    };
    const rows = Array.from(map.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((r) => ({ ...r, month: formatMonthLabel(r.month), Profit: r.Revenue - r.Expenses }));
    return rows.length > 0
      ? rows
      : [{ month: formatMonthLabel(today.slice(0, 7)), Revenue: 0, Expenses: 0, Profit: 0 }];
  }, [filteredBookings, filteredExpenses, today]);

  // Chart 2: Booking Status Distribution
  const statusSeries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of filteredBookings) {
      counts.set(b.status, (counts.get(b.status) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name,
      value,
      color: STATUS_COLORS[name] || '#64748b',
    }));
  }, [filteredBookings]);

  const expiryAlerts = notifications.filter((n) => n.category === 'expiry');

  // Samriddhi Travels Optimization Analytics: Channels, Top Routes & Pending Receivables
  const channelSeries = useMemo(() => {
    const map = new Map<string, { channel: string; trips: number; revenue: number }>();
    for (const b of filteredBookings) {
      if (b.status === 'Cancelled') continue;
      const match = (b.special_instructions || '').match(/Booked By:\s*([^·]+)/i);
      const channel = match ? match[1].trim() : 'Direct / Self';
      const cur = map.get(channel) || { channel, trips: 0, revenue: 0 };
      cur.trips += 1;
      cur.revenue += Number(b.total_amount) || 0;
      map.set(channel, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredBookings]);

  const topRoutes = useMemo(() => {
    const map = new Map<string, { route: string; trips: number; revenue: number; km: number }>();
    for (const b of filteredBookings) {
      if (b.status === 'Cancelled') continue;
      const route = `${b.pickup_location} → ${b.destination}`;
      const cur = map.get(route) || { route, trips: 0, revenue: 0, km: 0 };
      cur.trips += 1;
      cur.revenue += Number(b.total_amount) || 0;
      cur.km += Number(b.estimated_distance_km) || 0;
      map.set(route, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);
  }, [filteredBookings]);

  const pendingCollections = useMemo(
    () =>
      filteredBookings
        .filter((b) => b.remaining_balance > 0 && b.status !== 'Cancelled')
        .sort((a, b) => b.remaining_balance - a.remaining_balance)
        .slice(0, 6),
    [filteredBookings]
  );

  const maxChannelRev = channelSeries[0]?.revenue || 1;

  return (
    <div className="space-y-6">
      {/* Filter & Quick Actions Toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1 bg-[var(--st-sand)] dark:bg-slate-900 p-1 rounded-lg border border-amber-900/15 dark:border-slate-800 overflow-x-auto max-w-full w-fit">
            {(
              [
                ['all', 'All Time'],
                ['today', 'Today'],
                ['yesterday', 'Yesterday'],
                ['week', 'This Week'],
                ['month', 'This Month'],
                ['last_month', 'Last Month'],
                ['year', 'This Year'],
                ['custom', 'Custom'],
              ] as [DateFilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDateFilter(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  dateFilter === key
                    ? 'bg-white dark:bg-slate-800 text-[var(--st-primary)] font-semibold dark:text-white shadow-sm'
                    : 'text-[var(--st-secondary)]/80 dark:text-slate-400 hover:text-[var(--st-primary)] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onQuickAction('booking')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 whitespace-nowrap"
            >
              <CalendarPlus className="w-3.5 h-3.5" /> New Booking
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('customer')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add Customer
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('expense')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5" /> Add Expense
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('trip')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 whitespace-nowrap"
            >
              <Navigation className="w-3.5 h-3.5" /> Start Trip
            </button>
            <button
              type="button"
              onClick={() => onQuickAction('quotation')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" /> Quotation PDF
            </button>
          </div>
        </div>
      </div>

      {dateFilter === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs">
          <label className="flex items-center gap-2">
            <span className="text-slate-500">From</span>
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-slate-500">To</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </label>
        </div>
      )}

      {/* Primary KPI Strip (Financials & Operations from real DB) */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4" aria-label="Financial summary">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Revenue</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatINR(financials.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Collected {formatINR(financials.totalCollected)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Expenses</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatINR(financials.totalExpenses)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Trip {formatINR(financials.directTripExpenses)} · Ops {formatINR(financials.generalBusinessExpenses)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Net Operating Profit</p>
          <p
            className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
              financials.operatingProfit >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatINR(financials.operatingProfit)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Trip Profit {formatINR(financials.tripProfit)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending Receivables</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
            {formatINR(financials.pendingCustomerPayments)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Driver Dues {formatINR(pendingDriverPayments)}
          </p>
        </div>
      </section>

      {/* Secondary Operations KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3" aria-label="Fleet and booking counts">
        {[
          { label: 'Total Bookings', value: filteredBookings.length, meta: `${todaysBookings} today` },
          { label: 'Upcoming Trips', value: upcomingTrips, meta: 'Scheduled ahead' },
          { label: 'Completed Trips', value: completedTrips, meta: `${cancelledTrips} cancelled` },
          { label: 'Available Vehicles', value: availableVehicles, meta: `of ${vehicles.length} fleet` },
          { label: 'Vehicles On Trip', value: activeVehicles, meta: 'Live dispatch' },
          { label: 'Active Drivers', value: activeDrivers, meta: `${drivers.length} total` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{stat.label}</p>
            <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {stat.value}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{stat.meta}</p>
          </div>
        ))}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Monthly Revenue, Expenses & Operating Profit
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calculated directly from confirmed bookings and expense ledger records
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(value: unknown) => formatINR(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="Revenue" fill="#0B3948" radius={[4, 4, 0, 0]} maxBarSize={34} />
                <Bar dataKey="Expenses" fill="#D95D14" radius={[4, 4, 0, 0]} maxBarSize={34} />
                <Bar dataKey="Profit" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
            Booking Status Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Active pipeline across {filteredBookings.length} booking(s)
          </p>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusSeries}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {statusSeries.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1.5 text-xs">
            {statusSeries.map((s) => (
              <div key={s.name} className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">{s.name}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Optimization Intelligence Row: Booking Channels + Top Routes + Pending Dues */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Booking Channels (Booked By)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Revenue share by broker &amp; direct source
              </p>
            </div>
          </div>
          <div className="space-y-3">
            {channelSeries.map((c) => {
              const pct = Math.max(8, Math.round((c.revenue / maxChannelRev) * 100));
              return (
                <div key={c.channel} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {c.channel}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {c.trips} trips · <strong className="text-slate-900 dark:text-white">{formatINR(c.revenue)}</strong>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--st-sand)] dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--st-primary)] dark:bg-amber-400"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Top Corridors by Revenue
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Highest-earning routes from Gonda hub
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="text-xs font-medium text-slate-600 dark:text-amber-400 hover:underline whitespace-nowrap"
            >
              Route Map
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {topRoutes.map((r) => (
              <div key={r.route} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-white truncate">{r.route}</p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {r.trips} trip(s) · avg {formatINR(Math.round(r.revenue / r.trips))}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  {formatINR(r.revenue)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="md:col-span-2 xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pending Collections Watchlist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bookings flagged with open receivables
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
            >
              Settle Dues
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingCollections.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                All bookings in this period are fully settled.
              </p>
            ) : (
              pendingCollections.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-white truncate">
                      {b.customer_name} · <span className="font-mono text-slate-500">{b.booking_number}</span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {b.pickup_location} → {b.destination} · {formatINDate(b.journey_start_date)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    {formatINR(b.remaining_balance)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Bottom Activity Grid: Recent Bookings + Expiring Documents */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Bookings</h2>
            <button
              type="button"
              onClick={() => onNavigate('bookings')}
              className="text-xs font-medium text-slate-600 dark:text-amber-400 hover:underline"
            >
              View All ({filteredBookings.length})
            </button>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredBookings.slice(0, 6).map((b) => (
              <div key={b.id} className="p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">
                    {b.customer_name}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatINR(b.total_amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {b.pickup_location} → {b.destination}
                  </span>
                  <span className="font-mono shrink-0">{formatINDate(b.journey_start_date)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-mono text-[11px] text-slate-500">{b.booking_number}</span>
                  <span className={b.remaining_balance > 0 ? 'text-amber-700 dark:text-amber-400 font-medium' : 'text-emerald-700 dark:text-emerald-400 font-medium'}>
                    {b.remaining_balance > 0 ? `Due ${formatINR(b.remaining_balance)}` : b.status}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet/Desktop Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Booking</th>
                  <th className="px-4 py-2.5 font-medium">Route</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total</th>
                  <th className="px-5 py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBookings.slice(0, 6).map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-white">{b.customer_name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{b.booking_number}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {b.pickup_location} → {b.destination}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {formatINDate(b.journey_start_date)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold">
                      {formatINR(b.total_amount)}
                    </td>
                    <td className="px-5 py-3 text-right font-medium text-slate-700 dark:text-slate-300">
                      {b.status}
                    </td>
                  </tr>
                ))}
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                      No bookings match the selected date range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Compliance & Document Expiry Alerts
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('vehicles')}
              className="text-xs font-medium text-slate-600 dark:text-amber-400 hover:underline"
            >
              Manage Fleet
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 px-5">
            {expiryAlerts.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                All vehicle insurance, permit, fitness, PUC, and driver licences are valid.
              </p>
            ) : (
              expiryAlerts.map((alert) => (
                <div key={alert.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{alert.title}</p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">{alert.message}</p>
                  </div>
                  <span
                    className={`font-semibold whitespace-nowrap ${
                      alert.severity === 'critical'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {alert.severity === 'critical' ? 'Expired' : 'Expiring'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
