import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Check,
  Edit,
  ExternalLink,
  FileDown,
  MapPin,
  Play,
  Route,
  Search,
  X,
} from 'lucide-react';
import type { AgencySettings, Driver, Trip, Vehicle } from '../../types/tms';
import { formatDuration, formatINR, formatIndianMobile } from '../../utils/formatters';
import { downloadTripSheetPDF } from '../../utils/exporters';
import { tmsApi } from '../../utils/apiClient';
import { LeafletRouteMap } from './LeafletRouteMap';

interface TripsRoutesViewProps {
  agency: AgencySettings;
  trips: Trip[];
  vehicles: Vehicle[];
  drivers: Driver[];
  onRefresh: () => Promise<void>;
}

export const TripsRoutesView: React.FC<TripsRoutesViewProps> = ({
  agency,
  trips,
  vehicles,
  drivers,
  onRefresh,
}) => {
  const [selectedTripId, setSelectedTripId] = useState<string | null>(trips[0]?.id || null);
  const [tripSearch, setTripSearch] = useState('');
  const [plannerOrigin, setPlannerOrigin] = useState('Gonda');
  const [plannerStops, setPlannerStops] = useState('Ayodhya');
  const [plannerDest, setPlannerDest] = useState('Lucknow');
  const [customRoute, setCustomRoute] = useState<{
    coordinates: [number, number][];
    waypoints: Array<{ lat: number; lng: number; label: string }>;
    distanceKm: number;
    durationMins: number;
    provider: string;
  } | null>(null);
  const [routing, setRouting] = useState(false);

  const [startOdo, setStartOdo] = useState('');
  const [closeOdo, setCloseOdo] = useState('');
  const [tripNotes, setTripNotes] = useState('');
  const [opLoading, setOpLoading] = useState(false);
  const [opMessage, setOpMessage] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter(
      (t) =>
        t.trip_number.toLowerCase().includes(q) ||
        t.starting_location.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        (t.customer_name || '').toLowerCase().includes(q) ||
        (t.status || '').toLowerCase().includes(q)
    );
  }, [trips, tripSearch]);

  const selectedTrip =
    trips.find((t) => t.id === selectedTripId) || filteredTrips[0] || trips[0] || null;
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);
  const driverMap = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);

  React.useEffect(() => {
    if (selectedTrip) {
      setStartOdo(String(selectedTrip.starting_odometer || ''));
      setCloseOdo(String(selectedTrip.closing_odometer || ''));
      setTripNotes(selectedTrip.notes || '');
      setCustomRoute(null);
    }
  }, [selectedTrip?.id]);

  const handlePlanCustomRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setRouting(true);
    setOpMessage('');
    try {
      const mid = plannerStops
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await tmsApi.computeRoute([plannerOrigin, ...mid, plannerDest]);
      setCustomRoute(res);
    } catch (err) {
      setOpMessage(err instanceof Error ? err.message : 'Route calculation failed.');
    } finally {
      setRouting(false);
    }
  };

  const handleOperate = async (action: 'start' | 'update' | 'complete') => {
    if (!selectedTrip) return;
    setOpLoading(true);
    setOpMessage('');
    try {
      await tmsApi.operateTrip(selectedTrip.id, {
        action,
        starting_odometer: Number(startOdo) || selectedTrip.starting_odometer,
        closing_odometer: Number(closeOdo) || selectedTrip.closing_odometer,
        notes: tripNotes,
      });
      await onRefresh();
      setOpMessage(
        action === 'start'
          ? 'Trip started and vehicle/driver marked On Trip.'
          : action === 'complete'
          ? 'Trip completed. Odometer synced to fleet vehicle.'
          : 'Trip readings updated.'
      );
    } catch (err) {
      setOpMessage(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setOpLoading(false);
    }
  };

  const openEditTrip = (t: Trip) => {
    setEditingId(t.id);
    setStartOdo(String(t.starting_odometer || ''));
    setCloseOdo(String(t.closing_odometer || ''));
    setTripNotes(t.notes || '');
    setPlannerOrigin(t.starting_location);
    setPlannerDest(t.destination);
    setPlannerStops((t.stops || []).map((s) => s.location).join(', '));
  };

  const handleUpdateTrip = async (id: string) => {
    setOpLoading(true);
    setOpMessage('');
    try {
      await tmsApi.updateTrip(id, {
        starting_location: plannerOrigin,
        destination: plannerDest,
        stops_json: plannerStops
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((location, idx) => ({ sequence: idx + 1, location })),
        starting_odometer: Number(startOdo) || 0,
        closing_odometer: Number(closeOdo) || 0,
        notes: tripNotes,
        status: selectedTrip?.status || 'Scheduled',
      });
      await onRefresh();
      setEditingId(null);
      setOpMessage('Trip updated successfully.');
    } catch (err) {
      setOpMessage(err instanceof Error ? err.message : 'Failed to update trip.');
    } finally {
      setOpLoading(false);
    }
  };

  const activeCoords: [number, number][] = customRoute
    ? customRoute.coordinates
    : selectedTrip?.route_coordinates && selectedTrip.route_coordinates.length >= 2
    ? selectedTrip.route_coordinates
    : [
        [27.1339, 81.9619],
        [26.8467, 80.9462],
      ];

  const activeWaypoints = customRoute
    ? customRoute.waypoints
    : selectedTrip && selectedTrip.route_coordinates.length >= 2
    ? [
        {
          lat: selectedTrip.route_coordinates[0][0],
          lng: selectedTrip.route_coordinates[0][1],
          label: selectedTrip.starting_location,
        },
        {
          lat: selectedTrip.route_coordinates[selectedTrip.route_coordinates.length - 1][0],
          lng: selectedTrip.route_coordinates[selectedTrip.route_coordinates.length - 1][1],
          label: selectedTrip.destination,
        },
      ]
    : [];

  const osmNavUrl = selectedTrip
    ? `https://www.openstreetmap.org/directions?route=${encodeURIComponent(selectedTrip.starting_location)};${encodeURIComponent(selectedTrip.destination)}`
    : 'https://www.openstreetmap.org';

  return (
    <div className="space-y-6">
      {/* Free OpenStreetMap + OSRM Route Calculator Bar */}
      <form
        onSubmit={handlePlanCustomRoute}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-end gap-3 text-xs"
      >
        <div className="flex-1">
          <label htmlFor="rt-origin" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
            Origin (OpenStreetMap / OSRM Free Routing)
          </label>
          <input
            id="rt-origin"
            value={plannerOrigin}
            onChange={(e) => setPlannerOrigin(e.target.value)}
            placeholder="Gonda"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="rt-stops" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
            Intermediate Stops (optional)
          </label>
          <input
            id="rt-stops"
            value={plannerStops}
            onChange={(e) => setPlannerStops(e.target.value)}
            placeholder="Ayodhya, Barabanki"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex-1">
          <label htmlFor="rt-dest" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
            Destination
          </label>
          <input
            id="rt-dest"
            value={plannerDest}
            onChange={(e) => setPlannerDest(e.target.value)}
            placeholder="Lucknow"
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={routing}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold whitespace-nowrap"
        >
          <Route className="w-3.5 h-3.5" />
          {routing ? 'Routing...' : 'Plot Free Route'}
        </button>
      </form>

      {customRoute && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>
            Planned Route ({plannerOrigin} → {plannerDest}):{' '}
            <strong className="font-mono">{customRoute.distanceKm} km</strong> · Est.{' '}
            <strong className="font-mono">{formatDuration(customRoute.durationMins)}</strong>
          </span>
          <span className="text-slate-500">Engine: {customRoute.provider}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Trip Queue */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>Active & Historical Trips</span>
              <span className="font-mono tabular-nums">{filteredTrips.length} / {trips.length}</span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search trips"
                value={tripSearch}
                onChange={(e) => setTripSearch(e.target.value)}
                placeholder="Search TRP#, route, customer..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto">
            {filteredTrips.map((t) => {
              const veh = t.vehicle_id ? vehicleMap.get(t.vehicle_id) : null;
              const drv = t.driver_id ? driverMap.get(t.driver_id) : null;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTripId(t.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    selectedTrip?.id === t.id
                      ? 'bg-slate-100 dark:bg-slate-800'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {t.trip_number}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        t.status === 'Completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : t.status === 'Started' || t.status === 'In Transit'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                    {t.starting_location} → {t.destination}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {t.customer_name || 'Guest'} · {veh ? veh.registration_number : 'No Vehicle'} · {drv ? drv.full_name : 'No Driver'}
                  </p>
                  <div className="mt-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditTrip(t);
                      }}
                      disabled={editingId !== null && editingId !== t.id}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-300"
                    >
                      {editingId === t.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                      Edit
                    </button>
                  </div>
                </button>
              );
            })}
            {filteredTrips.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                No matching trips found.
              </p>
            )}
          </div>
        </div>

        {/* Right: Interactive Leaflet Map + Trip Operations */}
        <div className="lg:col-span-8 space-y-4">
          <LeafletRouteMap coordinates={activeCoords} waypoints={activeWaypoints} heightClass="h-80" />

          {selectedTrip && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono text-slate-500">
                    {selectedTrip.trip_number} · Booking {selectedTrip.booking_number || selectedTrip.booking_id}
                  </p>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedTrip.starting_location} → {selectedTrip.destination}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Customer: {selectedTrip.customer_name} ({formatIndianMobile(selectedTrip.customer_mobile)}) · Planned {selectedTrip.planned_distance_km} km ({formatDuration(selectedTrip.estimated_duration_mins)})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={osmNavUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> OpenStreetMap Nav
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTripSheetPDF(
                        agency,
                        selectedTrip,
                        selectedTrip.vehicle_id ? vehicleMap.get(selectedTrip.vehicle_id) : null,
                        selectedTrip.driver_id ? driverMap.get(selectedTrip.driver_id) : null
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FileDown className="w-3.5 h-3.5" /> Trip Sheet PDF
                  </button>
                </div>
              </div>

              {opMessage && (
                <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200">
                  {opMessage}
                </div>
              )}

              {/* Odometer & Trip Expense Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="font-sans text-[11px] text-slate-500">Total KM</p>
                  <p className="text-base font-bold mt-0.5">{selectedTrip.total_km} km</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="font-sans text-[11px] text-slate-500">Fuel Cost</p>
                  <p className="text-base font-bold mt-0.5">{formatINR(selectedTrip.fuel_cost)}</p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="font-sans text-[11px] text-slate-500">Toll + Parking</p>
                  <p className="text-base font-bold mt-0.5">
                    {formatINR(selectedTrip.toll_cost + selectedTrip.parking_cost)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <p className="font-sans text-[11px] text-slate-500">Driver Allowance</p>
                  <p className="text-base font-bold mt-0.5">{formatINR(selectedTrip.driver_allowance)}</p>
                </div>
              </div>

              {/* Odometer & Lifecycle Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label htmlFor="t-start-odo" className="block font-medium mb-1">Starting Odometer (KM)</label>
                  <input
                    id="t-start-odo"
                    type="number"
                    value={startOdo}
                    onChange={(e) => setStartOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="t-close-odo" className="block font-medium mb-1">Closing Odometer (KM)</label>
                  <input
                    id="t-close-odo"
                    type="number"
                    value={closeOdo}
                    onChange={(e) => setCloseOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="t-notes" className="block font-medium mb-1">Trip Notes</label>
                  <input
                    id="t-notes"
                    value={tripNotes}
                    onChange={(e) => setTripNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {selectedTrip.status === 'Scheduled' && (
                  <button
                    type="button"
                    disabled={opLoading}
                    onClick={() => handleOperate('start')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-500"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Trip
                  </button>
                )}
                <button
                  type="button"
                  disabled={opLoading}
                  onClick={() => handleOperate('update')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  <MapPin className="w-3.5 h-3.5" /> Save Odometer
                </button>
                {selectedTrip.status !== 'Completed' && (
                  <button
                    type="button"
                    disabled={opLoading}
                    onClick={() => handleOperate('complete')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Complete Trip
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Trip Modal */}
      {editingId && selectedTrip && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Edit Trip</h2>
              <button type="button" onClick={() => setEditingId(null)} aria-label="Close edit trip">
                <X className="w-4 h-4" />
              </button>
            </div>
            {opMessage && <p className="text-xs text-slate-600 dark:text-slate-400">{opMessage}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleUpdateTrip(editingId!);
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="et-origin" className="block font-medium mb-1">Starting Location *</label>
                  <input
                    id="et-origin"
                    required
                    value={plannerOrigin}
                    onChange={(e) => setPlannerOrigin(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="et-dest" className="block font-medium mb-1">Destination *</label>
                  <input
                    id="et-dest"
                    required
                    value={plannerDest}
                    onChange={(e) => setPlannerDest(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="et-stops" className="block font-medium mb-1">Intermediate Stops (comma separated)</label>
                  <input
                    id="et-stops"
                    value={plannerStops}
                    onChange={(e) => setPlannerStops(e.target.value)}
                    placeholder="Ayodhya, Barabanki"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="et-status" className="block font-medium mb-1">Status</label>
                  <select
                    id="et-status"
                    value={selectedTrip.status}
                    onChange={(e) => {
                      // status is informational; lifecycle handled via operate buttons
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="Started">Started</option>
                    <option value="In Transit">In Transit</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="et-start-odo" className="block font-medium mb-1">Starting Odometer (KM)</label>
                  <input
                    id="et-start-odo"
                    type="number"
                    value={startOdo}
                    onChange={(e) => setStartOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="et-close-odo" className="block font-medium mb-1">Closing Odometer (KM)</label>
                  <input
                    id="et-close-odo"
                    type="number"
                    value={closeOdo}
                    onChange={(e) => setCloseOdo(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="et-notes" className="block font-medium mb-1">Trip Notes</label>
                <input
                  id="et-notes"
                  value={tripNotes}
                  onChange={(e) => setTripNotes(e.target.value)}
                  placeholder="Trip notes and special instructions"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={opLoading}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold"
                >
                  {opLoading ? 'Updating...' : 'Update Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
