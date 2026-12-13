import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  Search,
  Trash2,
  User,
  CheckCircle,
  RefreshCw,
} from 'lucide-react';
import type { ArchiveRecord, ArchiveAuditEntry } from '../../types/tms';
import { tmsApi } from '../../utils/apiClient';
import { formatINDate } from '../../utils/formatters';

const MODULE_LABELS: Record<string, string> = {
  customers: 'Customers',
  drivers: 'Drivers',
  vehicles: 'Vehicles',
  bookings: 'Bookings',
  trips: 'Trips',
  expenses: 'Expenses',
  customer_payments: 'Customer Payments',
  driver_payments: 'Driver Payments',
  documents: 'Documents',
  advance_bookings: 'Advance Bookings',
};

interface ArchiveManagementViewProps {
  onRefresh: () => Promise<void>;
}

export const ArchiveManagementView: React.FC<ArchiveManagementViewProps> = ({
  onRefresh,
}) => {
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [moduleFilter, setModuleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [archivedByFilter, setArchivedByFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewingRecord, setViewingRecord] = useState<ArchiveRecord | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await tmsApi.getArchiveRecords({
        module: moduleFilter || undefined,
        search: search || undefined,
        archived_by: archivedByFilter || undefined,
        page,
        page_size: pageSize,
      });
      setRecords(res.records);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load archived records.');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, moduleFilter, search, archivedByFilter]);

  const handleRestore = async (id: string) => {
    if (!window.confirm('Are you sure you want to restore this record?')) return;
    setRestoringId(id);
    try {
      const res = await tmsApi.restoreArchiveRecord(id);
      setNotice(res.message);
      setRestoringId(null);
      await loadRecords();
      await onRefresh();
    } catch (err) {
      setRestoringId(null);
      setError(err instanceof Error ? err.message : 'Failed to restore record.');
    }
  };

  const handleDismissNotice = () => setNotice('');

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  if (viewingRecord) {
    return (
      <ArchiveRecordDetailView
        record={viewingRecord}
        onClose={() => setViewingRecord(null)}
        onRestored={loadRecords}
        onRefresh={onRefresh}
      />
    );
  }

  return (
    <div className="samriddhi-tms-app min-h-screen bg-[var(--st-canvas)] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-teal-900 dark:text-teal-100">
              Archive Management
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              View and restore archived records. Only Owner and Super Admin can archive or restore records.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadRecords}
              disabled={loading}
              className="flex items-center gap-2 px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded bg-red-50 border border-red-200 text-red-800 text-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 p-3 rounded bg-green-50 border border-green-200 text-green-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {notice}
            <button
              onClick={handleDismissNotice}
              className="ml-auto text-green-600 hover:text-green-800"
            >
              ×
            </button>
          </div>
        )}

        <div className="mb-4 bg-white dark:bg-slate-800 p-4 rounded-lg border border-slate-200 dark:border-slate-700">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name, ID, module..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="relative w-full sm:w-64">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="">All Modules</option>
                {Object.entries(MODULE_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative w-full sm:w-64">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Archived by user..."
                value={archivedByFilter}
                onChange={(e) => setArchivedByFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md text-sm bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Record</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Module</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Archived By</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Archived Date</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Reason</th>
                <th className="text-right pb-3 text-slate-500 dark:text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr
                  key={record.id}
                  className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50"
                >
                  <td className="py-3 text-slate-900 dark:text-slate-100 font-medium">
                    {record.record_name}
                  </td>
                  <td className="py-3 text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-xs font-medium border border-teal-100 dark:border-teal-800">
                      {MODULE_LABELS[record.module] || record.module}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {record.archived_by_name || record.archived_by}
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {formatINDate(record.archived_at)}
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300 text-sm max-w-xs truncate">
                    {record.archive_reason || '—'}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setViewingRecord(record)}
                        className="p-2 text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400"
                        title="View Details"
                      >
                        <User className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleRestore(record.record_id)}
                        disabled={restoringId === record.record_id}
                        className="p-2 text-teal-600 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300"
                        title="Restore Record"
                      >
                        {restoringId === record.record_id ? (
                          <Clock className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    No archived records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {total > pageSize && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <div className="text-slate-600 dark:text-slate-400">
              Showing {((page - 1) * pageSize + 1)}-{Math.min(page * pageSize, total)} of {total}
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || loading}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={page * pageSize >= total || loading}
                className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded-md text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface ArchiveRecordDetailViewProps {
  record: ArchiveRecord;
  onClose: () => void;
  onRestored: () => void;
  onRefresh: () => Promise<void>;
}

function ArchiveRecordDetailView({
  record,
  onClose,
  onRestored,
  onRefresh,
}: ArchiveRecordDetailViewProps) {
  const [history, setHistory] = useState<ArchiveAuditEntry[]>([]);
  const [originalData, setOriginalData] = useState<Record<string, unknown> | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await tmsApi.getArchiveRecord(record.id);
      setHistory(res.history);
      setOriginalData(res.original_data);
    } catch (err) {
      // Non-fatal; history may be empty
    } finally {
      setLoadingHistory(false);
    }
  }, [record.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleRestore = async () => {
    if (!window.confirm('Are you sure you want to restore this record?')) return;
    try {
      const res = await tmsApi.restoreArchiveRecord(record.record_id);
      onRestored();
      onClose();
    } catch (err) {
      // Error handled by parent notice
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <button
          onClick={onClose}
          className="flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Archive
        </button>
        <h1 className="text-xl font-bold text-teal-900 dark:text-teal-100">
          Archived Record Details
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-6">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Original Record ({MODULE_LABELS[record.module] || record.module})
            </h2>
            {originalData ? (
              <table className="w-full text-sm">
                <tbody>
                  {Object.entries(originalData).map(([key, value]) => (
                    <tr
                      key={key}
                      className="border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <td className="py-2 text-slate-500 dark:text-slate-400 w-1/3 font-medium">
                        {key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </td>
                      <td className="py-2 text-slate-900 dark:text-slate-100">
                        {value === null || value === undefined || value === '' ? (
                          <span className="text-slate-400 italic">—</span>
                        ) : (
                          String(value)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-slate-500 dark:text-slate-400">
                Original data not available.
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-1">
          <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Archive Metadata
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Module</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {MODULE_LABELS[record.module] || record.module}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Record ID</span>
                <span className="text-slate-900 dark:text-slate-100 truncate">
                  {record.record_id}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Record Name</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {record.record_name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Archived By</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {record.archived_by_name || record.archived_by}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Archived Date</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {formatINDate(record.archived_at)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Previous Status</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {record.previous_status || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Archive Reason</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {record.archive_reason || '—'}
                </span>
              </div>
              {record.restored_at && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Restored By</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {record.restored_by_name || record.restored_by}
                  </span>
                </div>
              )}
              {record.restored_at && (
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Restored Date</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {formatINDate(record.restored_at)}
                  </span>
                </div>
              )}
            </div>

            <div className="mt-6">
              <button
                onClick={handleRestore}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-sm font-medium transition-colors"
              >
                <CheckCircle className="w-4 h-4" /> Restore Record
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 p-6">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
          Archive & Restore History
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Action</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Performed By</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Date</th>
                <th className="text-left pb-3 text-slate-500 dark:text-slate-400">Details</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-b border-slate-100 dark:border-slate-800"
                >
                  <td className="py-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                      entry.action === 'ARCHIVED'
                        ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400 border border-red-100 dark:border-red-800'
                        : 'bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400 border border-green-100 dark:border-green-800'
                    }`}>
                      {entry.action === 'ARCHIVED' ? (
                        <Trash2 className="w-3 h-3" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                      {entry.action}
                    </span>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {entry.performed_by_name || entry.performed_by}
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    {formatINDate(entry.performed_at)}
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300 text-sm max-w-xs truncate">
                    {entry.details || entry.reason || '—'}
                  </td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-4 text-center text-slate-500 dark:text-slate-400">
                    No history available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
