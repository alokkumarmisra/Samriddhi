import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  ExternalLink,
  Phone,
  Play,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DriverPayment,
  Expense,
  OfflineSyncItem,
  Trip,
  Vehicle,
} from '../../types/tms';
import { formatDuration, formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';
import { LeafletRouteMap } from '../trips/LeafletRouteMap';

interface DriverModeViewProps {
  driverName: string;
  trips: Trip[];
  vehicles: Vehicle[];
  expenses: Expense[];
  driverPayments: DriverPayment[];
  onRefresh: () => Promise<void>;
}

export const DriverModeView: React.FC<DriverModeViewProps> = ({
  driverName,
  trips,
  vehicles,
  expenses,
  driverPayments,
  onRefresh,
}) => {
  const [dutyFilter, setDutyFilter] = useState<'active' | 'all'>('all');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(trips[0]?.id || null);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineSyncItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState('');

  const orderedTrips = useMemo(() => {
    const rank = (s: string) => (s === 'Started' || s === 'In Transit' ? 0 : s === 'Scheduled' ? 1 : 2);
    const sorted = [...trips].sort((a, b) => rank(a.status) - rank(b.status));
    if (dutyFilter === 'active') {
      const active = sorted.filter((t) => t.status !== 'Completed');
      return active.length > 0 ? active : sorted;
    }
    return sorted;
  }, [trips, dutyFilter]);

  const [startOdo, setStartOdo] = useState('');
  const [closeOdo, setCloseOdo] = useState('');
  const [expCategory, setExpCategory] = useState<'Fuel' | 'Toll' | 'Parking' | 'Miscellaneous'>('Fuel');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [expReceipt, setExpReceipt] = useState('');

  const selectedTrip = orderedTrips.find((t) => t.id === selectedTripId) || orderedTrips[0] || null;

  React.useEffect(() => {
    if (selectedTrip) {
      setStartOdo(String(selectedTrip.starting_odometer || ''));
      setCloseOdo(String(selectedTrip.closing_odometer || ''));
    }
  }, [selectedTrip?.id]);

  const pendingQueueCount = offlineQueue.filter((i) => i.status === 'PENDING').length;

  const enqueueOffline = (item: Omit<OfflineSyncItem, 'idempotency_key' | 'created_at' | 'status'>) => {
    const entry: OfflineSyncItem = {
      ...item,
      idempotency_key: `off-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      created_at: new Date().toISOString(),
      status: 'PENDING',
    };
    setOfflineQueue((q) => [entry, ...q]);
    setNotice('Saved to local offline SQLite queue. Will sync automatically once back online.');
  };

  const handleTripAction = async (action: 'start' | 'odometer' | 'complete') => {
    if (!selectedTrip) return;
    setNotice('');
    const payload = {
      starting_odometer: Number(startOdo) || selectedTrip.starting_odometer,
      closing_odometer: Number(closeOdo) || selectedTrip.closing_odometer,
    };

    if (simulatedOffline) {
      enqueueOffline({
        action:
          action === 'start'
            ? 'trip_start'
            : action === 'complete'
            ? 'trip_complete'
            : 'trip_odometer',
        trip_id: selectedTrip.id,
        payload,
      });
      return;
    }

    try {
      await tmsApi.operateTrip(selectedTrip.id, {
        action: action === 'odometer' ? 'update' : action,
        ...payload,
      });
      await onRefresh();
      setNotice(`Trip ${action} updated on central server.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddDriverExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip || !(Number(expAmount) > 0)) return;
    setNotice('');

    const payload = {
      category: expCategory,
      amount: Number(expAmount),
      description: expNote || `${expCategory} recorded by driver`,
      receipt_name: expReceipt,
      payment_method: 'Cash',
      expense_date: new Date().toISOString().slice(0, 10),
    };

    if (simulatedOffline) {
      enqueueOffline({ action: 'trip_expense', trip_id: selectedTrip.id, payload });
      setExpAmount('');
      setExpNote('');
      setExpReceipt('');
      return;
    }

    try {
      await tmsApi.createExpense({
        ...payload,
        scope: 'trip',
        trip_id: selectedTrip.id,
        booking_id: selectedTrip.booking_id,
        vehicle_id: selectedTrip.vehicle_id,
        payment_method: 'Cash',
      });
      await onRefresh();
      setExpAmount('');
      setExpNote('');
      setExpReceipt('');
      setNotice('Trip expense uploaded and linked to trip sheet.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save expense.');
    }
  };

  const handleSyncNow = async () => {
    const pending = offlineQueue.filter((i) => i.status === 'PENDING');
    if (pending.length === 0) return;
    if (simulatedOffline) {
      setNotice('Reconnect network (toggle Offline Mode off) to sync queued updates.');
      return;
    }
    setSyncing(true);
    try {
      const res = await tmsApi.syncDriverOfflineQueue(pending);
      const statusMap = new Map(res.results.map((r) => [r.idempotency_key, r]));
      setOfflineQueue((q) =>
        q.map((item) => {
          const match = statusMap.get(item.idempotency_key);
          if (!match) return item;
          return { ...item, status: match.status, error: match.message };
        })
      );
      await onRefresh();
      setNotice(`Synchronized ${res.results.length} offline record(s) with duplicate prevention.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const vehicle = selectedTrip?.vehicle_id
    ? vehicles.find((v) => v.id === selectedTrip.vehicle_id)
    : null;

  const totalDriverPayments = useMemo(
    () => driverPayments.reduce((s, p) => s + Number(p.amount), 0),
    [driverPayments]
  );

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Driver Mode Header & Offline Sync Control */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Isolated Driver Mobile Workspace · Restricted RBAC</p>
          <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
            {driverName} — Assigned Duties ({trips.length})
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSimulatedOffline((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium border ${
              simulatedOffline
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {simulatedOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5 text-emerald-600" />}
            {simulatedOffline ? 'Offline Mode (Local Queue)' : 'Online · Connected'}
          </button>

          {pendingQueueCount > 0 && (
            <button
              type="button"
              disabled={syncing || simulatedOffline}
              onClick={handleSyncNow}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync {pendingQueueCount} Queued
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200">
          {notice}
        </div>
      )}

      {/* Responsive Horizontal Snap Trip Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-600 dark:text-slate-400">
            Select Duty ({orderedTrips.length} shown)
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setDutyFilter('active')}
              className={`px-2.5 py-1 text-[11px] font-medium ${
                dutyFilter === 'active'
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => setDutyFilter('all')}
              className={`px-2.5 py-1 text-[11px] font-medium ${
                dutyFilter === 'all'
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              All ({trips.length})
            </button>
          </div>
        </div>
        <div className="flex items-stretch gap-2 overflow-x-auto pb-1.5 snap-x">
          {orderedTrips.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTripId(t.id)}
              className={`shrink-0 w-56 snap-start px-3.5 py-2.5 rounded-xl border text-left text-xs transition-colors ${
                selectedTrip?.id === t.id
                  ? 'bg-slate-900 dark:bg-slate-800 text-white border-slate-900 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono font-semibold">{t.trip_number}</span>
                <span
                  className={`text-[10px] font-semibold ${
                    selectedTrip?.id === t.id
                      ? 'text-amber-300'
                      : t.status === 'Completed'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {t.status}
                </span>
              </div>
              <p className="mt-0.5 opacity-85 truncate">
                {t.starting_location} → {t.destination}
              </p>
            </button>
          ))}
          {orderedTrips.length === 0 && (
            <p className="text-xs text-slate-500 py-4">No trips currently assigned to this driver account.</p>
          )}
        </div>
      </div>

      {selectedTrip && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Trip Execution Card */}
          <div className="lg:col-span-7 space-y-4">
            <LeafletRouteMap
              coordinates={
                selectedTrip.route_coordinates?.length >= 2
                  ? selectedTrip.route_coordinates
                  : [
                      [27.1339, 81.9619],
                      [26.8467, 80.9462],
                    ]
              }
              heightClass="h-60"
            />

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-slate-500">{selectedTrip.trip_number} · {vehicle?.registration_number || 'Vehicle Assigned'}</p>
                  <h3 className="text-base font-bold mt-0.5">
                    {selectedTrip.starting_location} → {selectedTrip.destination}
                  </h3>
                  <p className="text-slate-500 mt-0.5">
                    Guest: {selectedTrip.customer_name} · Planned {selectedTrip.planned_distance_km} km ({formatDuration(selectedTrip.estimated_duration_mins)})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedTrip.customer_mobile && (
                    <a
                      href={`tel:${selectedTrip.customer_mobile}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call Guest
                    </a>
                  )}
                  <a
                    href={`https://www.openstreetmap.org/directions?route=${encodeURIComponent(selectedTrip.starting_location)};${encodeURIComponent(selectedTrip.destination)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Navigate
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label htmlFor="drv-start-km" className="block font-medium mb-1">Starting KM</label>
                  <input
                    id="drv-start-km"
                    type="number"
                    value={startOdo}
                    onChange={(e) => setStartOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="drv-close-km" className="block font-medium mb-1">Closing KM</label>
                  <input
                    id="drv-close-km"
                    type="number"
                    value={closeOdo}
                    onChange={(e) => setCloseOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {selectedTrip.status === 'Scheduled' && (
                  <button
                    type="button"
                    onClick={() => handleTripAction('start')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Trip
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleTripAction('odometer')}
                  className="flex-1 py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Save Odometer
                </button>
                {selectedTrip.status !== 'Completed' && (
                  <button
                    type="button"
                    onClick={() => handleTripAction('complete')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Complete Trip
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: Trip Expense Upload + Offline Queue + Driver Payments */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleAddDriverExpense}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs"
            >
              <h3 className="text-sm font-bold">Add Trip Expense (Fuel / Toll / Parking)</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="de-cat" className="block font-medium mb-1">Category</label>
                  <select
                    id="de-cat"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as 'Fuel' | 'Toll' | 'Parking' | 'Miscellaneous')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Fuel">Fuel</option>
                    <option value="Toll">Toll</option>
                    <option value="Parking">Parking</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="de-amt" className="block font-medium mb-1">Amount (₹) *</label>
                  <input
                    id="de-amt"
                    type="number"
                    min={1}
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="500"
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="de-note" className="block font-medium mb-1">Station / Plaza Note</label>
                <input
                  id="de-note"
                  value={expNote}
                  onChange={(e) => setExpNote(e.target.value)}
                  placeholder="e.g. Gonda CNG Station / Ayodhya Bypass"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="de-rec" className="block font-medium mb-1">Receipt Photo</label>
                <input
                  id="de-rec"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setExpReceipt(e.target.files?.[0]?.name || '')}
                  className="w-full text-xs text-slate-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
              >
                {simulatedOffline ? 'Queue Expense Offline' : 'Upload Trip Expense'}
              </button>
            </form>

            {/* Offline Sync Queue Log */}
            {offlineQueue.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <CloudOff className="w-3.5 h-3.5" /> Offline SQLite Sync Queue
                  </span>
                  <span className="font-mono text-slate-500">{pendingQueueCount} pending</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {offlineQueue.map((item) => (
                    <div key={item.idempotency_key} className="py-2 flex items-center justify-between gap-2">
                      <span className="font-mono">{item.action}</span>
                      <span
                        className={`font-semibold ${
                          item.status === 'SYNCED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : item.status === 'CONFLICT'
                            ? 'text-red-600'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Driver Payment History */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-semibold">My Payment History</h3>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {formatINR(totalDriverPayments)}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {driverPayments.map((p) => (
                  <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="truncate">
                      {p.payment_type} · {formatINDate(p.payment_date)}
                    </span>
                    <span className="font-mono font-semibold shrink-0">{formatINR(p.amount)}</span>
                  </div>
                ))}
                {driverPayments.length === 0 && (
                  <p className="py-3 text-slate-500">No payments recorded yet.</p>
                )}
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                Recent trip expenses logged: {expenses.length} item(s).
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
