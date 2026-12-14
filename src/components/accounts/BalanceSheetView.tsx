import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit,
  FileSpreadsheet,
  Monitor,
  Plus,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BalanceSheetCategory, BalanceSheetEntry } from '../../types/tms';
import { formatINDate, formatINR } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface BalanceSheetViewProps {
  entries: BalanceSheetEntry[];
  onRefresh: () => Promise<void>;
}

const CATEGORIES: BalanceSheetCategory[] = [
  'Partner Settlement',
  'Maintenance',
  'Asset',
  'Liability',
  'Income',
  'Expense',
  'Capital',
];

export const BalanceSheetView: React.FC<BalanceSheetViewProps> = ({
  entries,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [headFilter, setHeadFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState('ALL');
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Create form state
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [accountHead, setAccountHead] = useState('Alok Misra');
  const [category, setCategory] = useState<BalanceSheetCategory>('Partner Settlement');
  const [description, setDescription] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [debitAmount, setDebitAmount] = useState('');
  const [status, setStatus] = useState<'Settled' | 'Pending'>('Settled');
  const [saving, setSaving] = useState(false);

  const accountHeads = useMemo(() => {
    const map = new Map<string, { credit: number; debit: number; count: number }>();
    for (const e of entries) {
      const prev = map.get(e.account_head) || { credit: 0, debit: 0, count: 0 };
      prev.credit += Number(e.credit_amount || 0);
      prev.debit += Number(e.debit_amount || 0);
      prev.count += 1;
      map.set(e.account_head, prev);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ name, ...v, net: v.credit - v.debit }))
      .sort((a, b) => b.count - a.count);
  }, [entries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (headFilter !== 'ALL' && e.account_head !== headFilter) return false;
      if (catFilter !== 'ALL' && e.category !== catFilter) return false;
      if (!q) return true;
      return (
        e.account_head.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.month_label.toLowerCase().includes(q)
      );
    });
  }, [entries, search, headFilter, catFilter]);

  const totals = useMemo(() => {
    let credit = 0;
    let debit = 0;
    let pendingCount = 0;
    for (const e of filtered) {
      credit += Number(e.credit_amount || 0);
      debit += Number(e.debit_amount || 0);
      if (e.status === 'Pending') pendingCount++;
    }
    return { credit, debit, net: credit - debit, pendingCount };
  }, [filtered]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await tmsApi.createBalanceSheetEntry({
        entry_date: entryDate,
        account_head: accountHead,
        category,
        description,
        credit_amount: Number(creditAmount) || 0,
        debit_amount: Number(debitAmount) || 0,
        status,
        source_sheet: 'Manual',
      });
      await onRefresh();
      setShowCreate(false);
      setDescription('');
      setCreditAmount('');
      setDebitAmount('');
    } finally {
      setSaving(false);
    }
  };

  const openEditEntry = (e: BalanceSheetEntry) => {
    setEditingId(e.id);
    setEntryDate(e.entry_date);
    setAccountHead(e.account_head);
    setCategory(e.category);
    setDescription(e.description);
    setCreditAmount(String(e.credit_amount || 0));
    setDebitAmount(String(e.debit_amount || 0));
    setStatus(e.status);
    setShowCreate(false);
  };

  const handleUpdateEntry = async (id: string) => {
    setSaving(true);
    try {
      await tmsApi.updateBalanceSheetEntry(id, {
        entry_date: entryDate,
        account_head: accountHead,
        category,
        description,
        credit_amount: Number(creditAmount) || 0,
        debit_amount: Number(debitAmount) || 0,
        status,
        source_sheet: 'Manual',
      });
      await onRefresh();
      setEditingId(null);
      setShowCreate(false);
      setDescription('');
      setCreditAmount('');
      setDebitAmount('');
    } catch (err) {
      // errors surface via toast-like feedback; refresh to reflect state
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await tmsApi.deleteBalanceSheetEntry(id);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-600" />
            Balance Sheet &amp; Partner Ledger (Sheet 2)
          </h2>
          <p className="text-xs text-slate-500">
            Tracks Alok Misra, Pradeep Misra, Mother&apos;s Account, capital settlements, and fleet maintenance accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
                  <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Ledger Entry
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Credits (In)</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {formatINR(totals.credit)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Debits (Out)</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-1">
            {formatINR(totals.debit)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Net Position</p>
          <p
            className={`text-2xl font-mono font-bold tabular-nums mt-1 ${
              totals.net >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {totals.net >= 0 ? '+' : '-'}
            {formatINR(Math.abs(totals.net))}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pending Items</p>
          <p className="text-2xl font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {totals.pendingCount}
          </p>
        </div>
      </div>

      {/* Partner / Account Head Breakdown Strip */}
      {accountHeads.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {accountHeads.slice(0, 4).map((acc) => (
            <button
              key={acc.name}
              type="button"
              onClick={() => setHeadFilter((cur) => (cur === acc.name ? 'ALL' : acc.name))}
              className={`text-left p-3.5 rounded-xl border transition-colors text-xs ${
                headFilter === acc.name
                  ? 'border-slate-900 dark:border-amber-500 bg-slate-50 dark:bg-slate-800'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white truncate">{acc.name}</span>
                <span className="text-[10px] font-mono text-slate-500">{acc.count} txns</span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-2 font-mono tabular-nums text-[11px]">
                <span className="text-emerald-700 dark:text-emerald-400">Cr {formatINR(acc.credit)}</span>
                <span className="text-slate-600 dark:text-slate-400">Dr {formatINR(acc.debit)}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search balance sheet"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search description, partner, month..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <select
          aria-label="Filter account head"
          value={headFilter}
          onChange={(e) => setHeadFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Account Heads ({accountHeads.length})</option>
          {accountHeads.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name} ({a.count})
            </option>
          ))}
        </select>
        <select
          aria-label="Filter category"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Mobile Ledger Cards (< md) */}
      <div className="md:hidden space-y-2.5">
        {filtered.map((e) => (
          <div
            key={e.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                  <span title={e.data_source === 'google_sheet' || e.data_source === 'excel_import' ? 'Imported from Google Sheet/Excel' : 'Created in system'}>
                    {e.data_source === 'google_sheet' || e.data_source === 'excel_import' ? <FileSpreadsheet className="w-3 h-3 text-emerald-600 shrink-0" /> : <Monitor className="w-3 h-3 text-slate-400 shrink-0" />}
                  </span>
                  <span className="truncate">{e.account_head}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {formatINDate(e.entry_date)} · {e.category}
                </p>
              </div>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  e.status === 'Pending'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {e.status}
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300">{e.description}</p>
            <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800 font-mono tabular-nums">
              <div className="flex items-center gap-3">
                {e.credit_amount > 0 && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                    +{formatINR(e.credit_amount)}
                  </span>
                )}
                {e.debit_amount > 0 && (
                  <span className="text-slate-900 dark:text-slate-100 font-semibold">
                    -{formatINR(e.debit_amount)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditEntry(e)}
                  disabled={editingId !== null && editingId !== e.id}
                  className="p-1 rounded text-slate-400 hover:text-slate-600"
                >
                  {editingId === e.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(e.id)}
                  aria-label={`Delete ledger entry ${e.id}`}
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500">
            No balance sheet entries match your filters.
          </div>
        )}
      </div>

      {/* Desktop Table (>= md) */}
      <div className="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Account Head</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Description</th>
                <th className="py-3 px-4 font-semibold text-right">Credit (₹)</th>
                <th className="py-3 px-4 font-semibold text-right">Debit (₹)</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 whitespace-nowrap font-mono">{formatINDate(e.entry_date)}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5" title={e.data_source === 'google_sheet' || e.data_source === 'excel_import' ? 'Imported from Google Sheet/Excel' : 'Created in system'}>
                      {e.data_source === 'google_sheet' || e.data_source === 'excel_import' ? <FileSpreadsheet className="w-3 h-3 text-emerald-600" /> : <Monitor className="w-3 h-3 text-slate-400" />}
                      {e.account_head}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {e.category}
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                    {e.description}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {e.credit_amount > 0 ? formatINR(e.credit_amount) : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {e.debit_amount > 0 ? formatINR(e.debit_amount) : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`font-semibold ${
                        e.status === 'Pending'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {e.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditEntry(e)}
                        disabled={editingId !== null && editingId !== e.id}
                        className="p-1 rounded text-slate-400 hover:text-slate-600"
                      >
                        {editingId === e.id ? <Check className="w-3 h-3 animate-spin" /> : <Edit className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(e.id)}
                        aria-label={`Delete ledger entry ${e.id}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    No balance sheet entries found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Ledger Entry Modal */}
      {(showCreate || editingId) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (editingId) {
                handleUpdateEntry(editingId);
              } else {
                handleCreate(e);
              }
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold">
                {editingId ? 'Edit Ledger Entry' : 'Add Balance Sheet Entry'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setEditingId(null);
                }}
                aria-label="Close balance sheet form"
                className="p-1 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bs-date" className="block font-medium mb-1">Entry Date</label>
                <input
                  id="bs-date"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bs-head" className="block font-medium mb-1">Account Head *</label>
                <input
                  id="bs-head"
                  required
                  value={accountHead}
                  onChange={(e) => setAccountHead(e.target.value)}
                  placeholder="Alok Misra / Mother's Account"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bs-cat" className="block font-medium mb-1">Category</label>
                <select
                  id="bs-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BalanceSheetCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="bs-status" className="block font-medium mb-1">Status</label>
                <select
                  id="bs-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'Settled' | 'Pending')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Settled">Settled</option>
                  <option value="Pending">Pending</option>
                </select>
              </div>
              <div>
                <label htmlFor="bs-cr" className="block font-medium mb-1">Credit / Inflow (₹)</label>
                <input
                  id="bs-cr"
                  type="number"
                  min={0}
                  value={creditAmount}
                  onChange={(e) => setCreditAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="bs-dr" className="block font-medium mb-1">Debit / Outflow (₹)</label>
                <input
                  id="bs-dr"
                  type="number"
                  min={0}
                  value={debitAmount}
                  onChange={(e) => setDebitAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div>
              <label htmlFor="bs-desc" className="block font-medium mb-1">Description / Narration *</label>
              <input
                id="bs-desc"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Monthly settlement transferred to Mother's Account"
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
                {saving ? 'Saving...' : editingId ? 'Update Entry' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
