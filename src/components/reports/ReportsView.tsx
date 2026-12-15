import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type {
  AgencySettings,
  Booking,
  Customer,
  DocumentRecord,
  Driver,
  DriverPayment,
  Expense,
  Trip,
  Vehicle,
  VehicleMaintenance,
} from '../../types/tms';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadReportPDF,
} from '../../utils/exporters';
import { formatINDate, formatINR } from '../../utils/formatters';

interface ReportsViewProps {
  agency: AgencySettings;
  bookings: Booking[];
  trips: Trip[];
  customers: Customer[];
  vehicles: Vehicle[];
  drivers: Driver[];
  expenses: Expense[];
  driverPayments: DriverPayment[];
  maintenance: VehicleMaintenance[];
  documents: DocumentRecord[];
}

type ReportKey =
  | 'bookings'
  | 'revenue'
  | 'expenses'
  | 'vehicle_profit'
  | 'driver_perf'
  | 'trip_profit'
  | 'customer_outstanding'
  | 'driver_payments'
  | 'maintenance'
  | 'documents';

const REPORT_LIST: Array<{ id: ReportKey; label: string }> = [
  { id: 'bookings', label: 'Booking Register' },
  { id: 'revenue', label: 'Revenue Summary' },
  { id: 'expenses', label: 'Expense Ledger' },
  { id: 'vehicle_profit', label: 'Vehicle Profitability' },
  { id: 'driver_perf', label: 'Driver Performance' },
  { id: 'trip_profit', label: 'Trip Profitability' },
  { id: 'customer_outstanding', label: 'Customer Outstanding' },
  { id: 'driver_payments', label: 'Driver Payments' },
  { id: 'maintenance', label: 'Maintenance History' },
  { id: 'documents', label: 'Quotation & Invoice History' },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  agency,
  bookings,
  trips,
  customers,
  vehicles,
  drivers,
  expenses,
  driverPayments,
  maintenance,
  documents,
}) => {
  const [activeReport, setActiveReport] = useState<ReportKey>('bookings');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const inRange = (iso: string) => {
    const d = (iso || '').slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const reportData = useMemo(
    (): {
      title: string;
      headers: string[];
      rows: (string | number)[][];
      currencyColumns: number[];
    } => {
      const vMap = new Map(vehicles.map((v) => [v.id, v]));
      const dMap = new Map(drivers.map((d) => [d.id, d]));

      const moneyCols = (cols: number[]) => cols;

      if (activeReport === 'bookings') {
        const list = bookings.filter((b) => inRange(b.journey_start_date));
        return {
          title: 'Booking Register Report',
          headers: ['Booking ID', 'Date', 'Customer', 'Route', 'Category', 'Status', 'Total (INR)', 'Balance (INR)'],
          rows: list.map((b) => [
            b.booking_number,
            formatINDate(b.journey_start_date),
            b.customer_name,
            `${b.pickup_location} -> ${b.destination}`,
            b.booking_type,
            b.status,
            b.total_amount,
            b.remaining_balance,
          ]),
          currencyColumns: moneyCols([6, 7]),
        };
      }

      if (activeReport === 'revenue') {
        const list = bookings.filter(
          (b) => b.status !== 'Cancelled' && b.status !== 'Enquiry' && b.status !== 'Quotation Sent' && inRange(b.journey_start_date)
        );
        return {
          title: 'Revenue Report',
          headers: ['Booking ID', 'Date', 'Customer', 'Taxable', 'GST', 'Total Billed', 'Collected', 'Receivable'],
          rows: list.map((b) => [
            b.booking_number,
            formatINDate(b.journey_start_date),
            b.customer_name,
            b.total_amount - b.gst_amount,
            b.gst_amount,
            b.total_amount,
            b.paid_amount,
            b.remaining_balance,
          ]),
          currencyColumns: moneyCols([3, 4, 5, 6, 7]),
        };
      }

      if (activeReport === 'expenses') {
        const list = expenses.filter((e) => inRange(e.expense_date));
        return {
          title: 'Expense Report',
          headers: ['Expense ID', 'Date', 'Scope', 'Category', 'Method', 'Description', 'Amount (INR)'],
          rows: list.map((e) => [
            e.expense_number,
            formatINDate(e.expense_date),
            e.scope === 'trip' ? 'Trip' : 'Business',
            e.category,
            e.payment_method,
            e.description,
            e.amount,
          ]),
          currencyColumns: moneyCols([6]),
        };
      }

      if (activeReport === 'vehicle_profit') {
        return {
          title: 'Vehicle Revenue & Profitability Report',
          headers: ['Reg No.', 'Vehicle', 'Category', 'Trips', 'Revenue (INR)', 'Expenses (INR)', 'Net Profit (INR)'],
          rows: vehicles.map((v) => {
            const vBookings = bookings.filter(
              (b) => b.assigned_vehicle_id === v.id && b.status !== 'Cancelled' && b.status !== 'Enquiry' && inRange(b.journey_start_date)
            );
            const vExp = expenses.filter((e) => e.vehicle_id === v.id && inRange(e.expense_date));
            const rev = vBookings.reduce((s, b) => s + b.total_amount, 0);
            const exp = vExp.reduce((s, e) => s + e.amount, 0);
            return [v.registration_number, v.vehicle_name, v.category, vBookings.length, rev, exp, rev - exp];
          }),
          currencyColumns: moneyCols([4, 5, 6]),
        };
      }

      if (activeReport === 'driver_perf') {
        return {
          title: 'Driver Performance Report',
          headers: ['Driver ID', 'Driver Name', 'Trips Assigned', 'Completed', 'Total KM Driven', 'Allowances (INR)', 'Paid (INR)'],
          rows: drivers.map((d) => {
            const dTrips = trips.filter((t) => t.driver_id === d.id);
            const dPays = driverPayments.filter((p) => p.driver_id === d.id);
            return [
              d.driver_code,
              d.full_name,
              dTrips.length,
              dTrips.filter((t) => t.status === 'Completed').length,
              dTrips.reduce((s, t) => s + (t.total_km || 0), 0),
              dTrips.reduce((s, t) => s + (t.driver_allowance || 0), 0),
              dPays.reduce((s, p) => s + p.amount, 0),
            ];
          }),
          currencyColumns: moneyCols([5, 6, 7]),
        };
      }

      if (activeReport === 'trip_profit') {
        return {
          title: 'Trip Profitability Report',
          headers: ['Trip ID', 'Route', 'Vehicle', 'Driver', 'Revenue (INR)', 'Direct Expenses (INR)', 'Trip Profit (INR)'],
          rows: trips.map((t) => {
            const bk = bookings.find((b) => b.id === t.booking_id);
            const rev = bk ? bk.total_amount : 0;
            const directExp = expenses.filter((e) => e.trip_id === t.id).reduce((s, e) => s + e.amount, 0);
            return [
              t.trip_number,
              `${t.starting_location} -> ${t.destination}`,
              t.vehicle_id ? vMap.get(t.vehicle_id)?.registration_number || '—' : '—',
              t.driver_id ? dMap.get(t.driver_id)?.full_name || '—' : '—',
              rev,
              directExp,
              rev - directExp,
            ];
          }),
          currencyColumns: moneyCols([4, 5, 6]),
        };
      }

      if (activeReport === 'customer_outstanding') {
        return {
          title: 'Customer Outstanding Report',
          headers: ['Customer Code', 'Name', 'Mobile', 'Bookings', 'Total Billed', 'Paid', 'Outstanding (INR)'],
          rows: customers.map((c) => {
            const cb = bookings.filter((b) => b.customer_id === c.id && b.status !== 'Cancelled' && b.status !== 'Enquiry');
            const billed = cb.reduce((s, b) => s + b.total_amount, 0);
            const paid = cb.reduce((s, b) => s + b.paid_amount, 0);
            return [c.customer_code, c.full_name, c.mobile, cb.length, billed, paid, Math.max(0, billed - paid)];
          }),
          currencyColumns: moneyCols([4, 5, 6]),
        };
      }

      if (activeReport === 'driver_payments') {
        const list = driverPayments.filter((p) => inRange(p.payment_date));
        return {
          title: 'Driver Payment Statement',
          headers: ['Voucher No.', 'Date', 'Driver', 'Type', 'Method', 'Amount (INR)'],
          rows: list.map((p) => [
            p.voucher_number,
            formatINDate(p.payment_date),
            dMap.get(p.driver_id)?.full_name || '—',
            p.payment_type,
            p.payment_method,
            p.amount,
          ]),
          currencyColumns: moneyCols([5]),
        };
      }

      if (activeReport === 'maintenance') {
        const list = maintenance.filter((m) => inRange(m.service_date));
        return {
          title: 'Fleet Maintenance Report',
          headers: ['Date', 'Vehicle', 'Service Type', 'Odometer KM', 'Vendor', 'Cost (INR)', 'Next Due'],
          rows: list.map((m) => [
            formatINDate(m.service_date),
            vMap.get(m.vehicle_id)?.registration_number || '—',
            m.service_type,
            m.odometer_km,
            m.vendor,
            m.cost,
            formatINDate(m.next_due_date),
          ]),
          currencyColumns: moneyCols([5]),
        };
      }

      return {
        title: 'Quotation & Invoice History',
        headers: ['Document No.', 'Type', 'Issue Date', 'Subtotal', 'GST', 'Total (INR)', 'Status'],
        rows: documents.map((d) => [
          d.doc_number,
          d.doc_type === 'invoice' ? 'Tax Invoice' : 'Quotation',
          formatINDate(d.issue_date),
          d.subtotal,
          d.gst_amount,
          d.total_amount,
          d.status,
        ]),
        currencyColumns: moneyCols([3, 4, 5]),
      };
    },
    [
      activeReport,
      fromDate,
      toDate,
      bookings,
      trips,
      customers,
      vehicles,
      drivers,
      expenses,
      driverPayments,
      maintenance,
      documents,
    ]
  );

  const reportDateRange = fromDate && toDate
    ? `${formatINDate(fromDate)} to ${formatINDate(toDate)}`
    : fromDate || toDate
    ? formatINDate(fromDate || toDate)
    : '';

  return (
    <div className="space-y-5">
      {/* Report Selector & Export Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {REPORT_LIST.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setActiveReport(r.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                activeReport === r.id
                  ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-slate-900 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            aria-label="Report start date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            aria-label="Report end date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
          {fromDate || toDate ? (
            <span className="text-slate-400">
              {fromDate} {fromDate && toDate ? 'to' : ''} {toDate}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() =>
              downloadCsvReport(
                agency,
                reportData.title,
                reportData.headers,
                reportData.rows,
                { dateRange: reportDateRange, currencyColumns: reportData.currencyColumns }
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadExcelReport(
                reportData.title,
                reportData.headers,
                reportData.rows,
                { currencyColumns: reportData.currencyColumns }
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> Export Excel
          </button>
          <button
            type="button"
            onClick={() =>
              downloadReportPDF(agency, reportData.title, reportData.headers, reportData.rows, {
                dateRange: reportDateRange,
                currencyColumns: reportData.currencyColumns,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>

      {/* Report Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-slate-400" />
            <h2 className="text-sm font-semibold">{reportData.title}</h2>
          </div>
          <span className="text-xs font-mono text-slate-500">{reportData.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="px-4 py-3 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportData.rows.map((row, i) => (
                <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {row.map((cell, j) => {
                    const isCurrencyCol =
                      typeof cell === 'number' &&
                      (reportData.headers[j]?.includes('INR') ||
                        reportData.headers[j]?.includes('Taxable') ||
                        reportData.headers[j]?.includes('GST') ||
                        reportData.headers[j]?.includes('Total') ||
                        reportData.headers[j]?.includes('Paid') ||
                        reportData.headers[j]?.includes('Collected') ||
                        reportData.headers[j]?.includes('Receivable') ||
                        reportData.headers[j]?.includes('Subtotal'));
                    return (
                      <td
                        key={j}
                        className={`px-4 py-3 whitespace-nowrap ${
                          typeof cell === 'number' ? 'font-mono tabular-nums' : ''
                        }`}
                      >
                        {isCurrencyCol ? formatINR(cell) : cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {reportData.rows.length === 0 && (
                <tr>
                  <td colSpan={reportData.headers.length} className="px-4 py-8 text-center text-slate-500">
                    No records available for the selected date range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
