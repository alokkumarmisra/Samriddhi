import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldOff,
  Upload,
  X,
} from 'lucide-react';
import type { AdvanceBooking, BalanceSheetEntry, Booking } from '../../types/tms';
import {
  parseExcelWorkbookBuffer,
  type ParsedThreeSheetWorkbook,
} from '../../utils/workbookParser';
import { tmsApi } from '../../utils/apiClient';

interface ExcelWorkbookImportModalProps {
  bookings: Booking[];
  balanceSheetEntries: BalanceSheetEntry[];
  advanceBookings: AdvanceBooking[];
  onClose: () => void;
  onImported: () => Promise<void>;
}

export const ExcelWorkbookImportModal: React.FC<ExcelWorkbookImportModalProps> = ({
  bookings,
  balanceSheetEntries,
  advanceBookings,
  onClose,
  onImported,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedThreeSheetWorkbook | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [mode, setMode] = useState<'replace' | 'merge'>('merge');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [sheetUrl, setSheetUrl] = useState('https://docs.google.com/spreadsheets/d/1UulD_6NPK0s-FNp2P7-0GzfXVA8pghsfvGre2hbGCnY/edit?gid=484661249#gid=484661249');
  const [fetchingSheet, setFetchingSheet] = useState(false);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError('');
    setSuccessMsg('');

    try {
      const combined: ParsedThreeSheetWorkbook = {
        processedSheets: [],
        ignoredSheets: [],
        bookingInfoRows: [],
        balanceSheetRows: [],
        advanceBookingRows: [],
      };

      const names: string[] = [];
      for (const file of Array.from(files)) {
        names.push(file.name);
        const buf = await file.arrayBuffer();
        const res = parseExcelWorkbookBuffer(buf, file.name);
        combined.processedSheets.push(...res.processedSheets);
        combined.ignoredSheets.push(...res.ignoredSheets);
        combined.bookingInfoRows.push(...res.bookingInfoRows);
        combined.balanceSheetRows.push(...res.balanceSheetRows);
        combined.advanceBookingRows.push(...res.advanceBookingRows);
      }

      setSelectedFileName(names.join(', '));
      setParsed(combined);

      if (combined.processedSheets.length === 0) {
        setError(
          'No supported sheets detected. Ensure sheet or file names match "Booking Info", "Balance Sheet", or "Advance booking". Backup sheets are always ignored.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse workbook.');
    }
  };

  const handleFetchGoogleSheet = async () => {
    setError('');
    setSuccessMsg('');
    setFetchingSheet(true);
    try {
      const res = await tmsApi.fetchGoogleSheetWorkbook(sheetUrl);
      const combined: ParsedThreeSheetWorkbook = {
        processedSheets: [],
        ignoredSheets: (res.ignoredSheets || []) as any,
        bookingInfoRows: (res.bookingInfoRows || []) as any,
        balanceSheetRows: (res.balanceSheetRows || []) as any,
        advanceBookingRows: (res.advanceBookingRows || []) as any,
      };
      setParsed(combined);
      setSelectedFileName('Google Sheet (live link)');
      if ((combined.bookingInfoRows.length + combined.balanceSheetRows.length + combined.advanceBookingRows.length) === 0) {
        setError('No supported rows found in the Google Sheet. Check sheet names and sharing permissions.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch Google Sheet.');
    } finally {
      setFetchingSheet(false);
    }
  };
  const handleConfirmImport = async () => {
    if (!parsed) return;
    setImporting(true);
    setError('');
    try {
      const res = await tmsApi.importThreeSheetWorkbook({
        mode,
        source: selectedFileName.includes('Google Sheet') ? 'google_sheet' : 'excel_import',
        bookingInfoRows: parsed.bookingInfoRows,
        balanceSheetRows: parsed.balanceSheetRows,
        advanceBookingRows: parsed.advanceBookingRows,
        ignoredSheets: parsed.ignoredSheets,
      });
      await onImported();
      setSuccessMsg(
        `Imported ${res.imported.booking_info} Booking Info, ${res.imported.balance_sheet} Balance Sheet, and ${res.imported.advance_booking} Advance booking rows.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportThreeSheetExcel = () => {
    const wb = XLSX.utils.book_new();

    const bookingSheetData = bookings.map((b, idx) => ({
      SNo: idx + 1,
      'Booking Number': b.booking_number,
      'Start Date': b.journey_start_date,
      'End Date': b.journey_end_date,
      'Customer Name': b.customer_name,
      Mobile: b.mobile,
      Source: b.pickup_location,
      Destination: b.destination,
      Category: b.vehicle_category,
      'Trip Type': b.is_return_journey ? 'Both Side' : 'Drop Only',
      'Distance KM': b.estimated_distance_km,
      'Booking Amount': b.total_amount,
      Paid: b.paid_amount,
      Pending: b.remaining_balance,
      Status: b.status,
      Notes: b.special_instructions,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bookingSheetData), 'Booking Info');

    const balanceSheetData = balanceSheetEntries.map((e) => ({
      Date: e.entry_date,
      Month: e.month_label,
      'Account Head': e.account_head,
      Category: e.category,
      Description: e.description,
      Credit: e.credit_amount,
      Debit: e.debit_amount,
      Balance: e.running_balance,
      Status: e.status,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(balanceSheetData), 'Balance Sheet');

    const advanceSheetData = advanceBookings.map((a) => ({
      Ref: a.advance_ref,
      'Booking Date': a.booking_date,
      'Travel Date': a.travel_date,
      'Return Date': a.return_date,
      'Customer Name': a.customer_name,
      Mobile: a.customer_mobile,
      'Booked By': a.booked_by,
      Source: a.source_location,
      Destination: a.destination,
      Vehicle: a.vehicle_preference,
      'Trip Type': a.trip_type,
      'Est KM': a.estimated_km,
      'Total Fare': a.estimated_fare,
      'Advance Paid': a.advance_amount,
      Balance: a.balance_amount,
      Mode: a.payment_mode,
      'Received By': a.received_by,
      Status: a.status,
      Notes: a.notes,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(advanceSheetData), 'Advance booking');

    XLSX.writeFile(wb, 'Samriddhi_Travels_3_Sheets.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Excel 3-Sheet Sync (Samriddhi Travels)
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Processes Booking Info, Balance Sheet &amp; Advance booking — Backup Sheet excluded
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Excel importer"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Policy Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                3 Active Sheets Processed
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                1. Booking Info · 2. Balance Sheet · 3. Advance booking
              </p>
            </div>
            <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
              <p className="font-semibold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <ShieldOff className="w-3.5 h-3.5 text-amber-600" />
                Backup Sheet Strictly Ignored
              </p>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80 mt-1">
                Any tab named &ldquo;backup sheet&rdquo; or containing &ldquo;backup&rdquo; is skipped automatically.
              </p>
            </div>
          </div>

          {/* Google Sheet Import */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
            <p className="font-semibold text-slate-900 dark:text-white">Import from Google Sheet link (auto-fetch)</p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={sheetUrl}
                onChange={(e) => setSheetUrl(e.target.value)}
                placeholder="Paste Google Sheets URL"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={handleFetchGoogleSheet}
                disabled={fetchingSheet || !sheetUrl.trim()}
                className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50"
              >
                {fetchingSheet ? 'Fetching...' : 'Fetch Sheet'}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">Sheet must be shared as &quot;Anyone with the link can view&quot;. Fetched rows can then be appended/merged into the system.</p>
          </div>

          {/* Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-500 dark:hover:border-amber-500 rounded-xl p-6 text-center cursor-pointer transition-colors"
          >
            <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              Click to select your Excel file (.xlsx / .xls) or up to 3 CSV files
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {selectedFileName
                ? `Selected: ${selectedFileName}`
                : 'Runs 100% locally in your browser with open-source SheetJS — zero cloud upload.'}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.ods,.csv"
              multiple
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="hidden"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Detection Preview */}
          {parsed && (
            <div className="space-y-3 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-slate-900 dark:text-white">
                  Detected Workbook Sheets
                </h3>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
                  <button
                    type="button"
                    onClick={() => setMode('replace')}
                    className={`px-2.5 py-1 font-medium ${
                      mode === 'replace'
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Replace Sheet Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('merge')}
                    className={`px-2.5 py-1 font-medium ${
                      mode === 'merge'
                        ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Append / Merge
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {parsed.processedSheets.map((s, idx) => (
                  <div key={`${s.name}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
                      <p className="text-[11px] text-slate-500">
                        Mapped to:{' '}
                        {s.type === 'booking_info'
                          ? 'Booking Info (Bookings, Trips & Expenses)'
                          : s.type === 'balance_sheet'
                          ? 'Balance Sheet Ledger'
                          : 'Advance Bookings Pipeline'}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      {s.rowCount} rows
                    </span>
                  </div>
                ))}
                {parsed.ignoredSheets.map((s, idx) => (
                  <div key={`ign-${s.name}-${idx}`} className="py-2 flex items-center justify-between gap-2 opacity-75">
                    <div>
                      <p className="font-medium text-slate-600 dark:text-slate-400 line-through">{s.name}</p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">{s.reason}</p>
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-slate-500">SKIPPED</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleExportThreeSheetExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
            >
              <Download className="w-3.5 h-3.5" />
              Export 3-Sheet Excel (.xlsx)
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
              >
                Close
              </button>
              <button
                type="button"
                disabled={!parsed || parsed.processedSheets.length === 0 || importing}
                onClick={handleConfirmImport}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-semibold disabled:opacity-40"
              >
                {importing ? 'Importing...' : 'Import 3 Sheets'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
