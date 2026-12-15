/**
 * Samriddhi Travels — Public 7-Seater Car Trip Cost & Agent Commission Calculator
 *
 * Fully public, client-side calculator. No authentication required. All inputs are
 * editable illustrative defaults stored only in the browser — they never touch
 * official company commission settings, vehicle cost profiles, bookings, agent
 * ledger, or customer records.
 */
import React, { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clipboard,
  Copy,
  Download,
  FileText,
  HelpCircle,
  Link,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { formatINR } from '../../utils/formatters';
import {
  computeCarCommission,
  DEFAULT_CAR_COMMISSION_INPUTS,
  inputsToSearchParams,
  searchParamsToInputs,
  type CarCommissionInputs,
  type CarCommissionResults,
} from '../../utils/carCommissionCalculator';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const CALC_PATH = '/profit-calculator';

interface FieldDef {
  key: keyof CarCommissionInputs;
  label: string;
  suffix: string;
  placeholder?: string;
  hint?: string;
  group: 'booking' | 'distance-fuel' | 'expenses' | 'reserves-per-km' | 'financial';
}

const FIELD_DEFS: FieldDef[] = [
  // Booking
  { key: 'bookingAmount', label: 'Booking Amount', suffix: '₹', group: 'booking', hint: 'Total amount collected from the customer for the trip.' },
  { key: 'taxAmount', label: 'Tax Amount (GST)', suffix: '₹', group: 'booking', hint: 'Tax deducted to arrive at net booking revenue.' },
  // Distance & fuel
  { key: 'distanceKm', label: 'Total Distance', suffix: 'KM', group: 'distance-fuel', hint: 'Total trip distance in kilometres.' },
  { key: 'mileageKmPerL', label: 'Vehicle Mileage', suffix: 'KM/L', group: 'distance-fuel', hint: 'Kilometres the vehicle travels per litre of fuel.' },
  { key: 'fuelPricePerLitre', label: 'Fuel Price', suffix: '₹/L', group: 'distance-fuel', hint: 'Current fuel price per litre.' },
  // Expenses (flat)
  { key: 'driverAllowance', label: 'Driver Allowance', suffix: '₹', group: 'expenses', hint: 'Driver bata / allowance for the trip.' },
  { key: 'tollCharges', label: 'Toll Charges', suffix: '₹', group: 'expenses', hint: 'Total highway toll charges.' },
  { key: 'parkingCharges', label: 'Parking Charges', suffix: '₹', group: 'expenses', hint: 'Total parking charges.' },
  { key: 'cleaningExpenses', label: 'Cleaning Expenses', suffix: '₹', group: 'expenses', hint: 'Vehicle cleaning cost after the trip.' },
  { key: 'otherExpenses', label: 'Other Expenses', suffix: '₹', group: 'expenses', hint: 'Any miscellaneous trip expenses.' },
  { key: 'overheadAllocation', label: 'Overhead Allocation', suffix: '₹', group: 'expenses', hint: 'Allocated business overhead for this trip.' },
  // Reserves per KM
  { key: 'maintenanceReservePerKm', label: 'Maintenance Reserve', suffix: '₹/KM', group: 'reserves-per-km', hint: 'Reserve set aside per kilometre for maintenance.' },
  { key: 'tyreReservePerKm', label: 'Tyre Reserve', suffix: '₹/KM', group: 'reserves-per-km', hint: 'Reserve set aside per kilometre for tyre wear.' },
  { key: 'insurancePermitReservePerKm', label: 'Insurance / Permit Reserve', suffix: '₹/KM', group: 'reserves-per-km', hint: 'Reserve set aside per kilometre for insurance and permits.' },
  { key: 'depreciationReservePerKm', label: 'Depreciation Reserve', suffix: '₹/KM', group: 'reserves-per-km', hint: 'Reserve set aside per kilometre for vehicle depreciation.' },
  // Commission
  { key: 'agentCommissionPercent', label: 'Agent Commission %', suffix: '%', group: 'financial', hint: 'Commission percentage applied to positive operating profit.' },
];

const GROUP_LABELS: Record<FieldDef['group'], string> = {
  booking: 'Booking & Tax',
  'distance-fuel': 'Distance & Fuel',
  expenses: 'Flat Expenses',
  'reserves-per-km': 'Per-KM Reserves',
  financial: 'Agent Commission',
};

function clampDecimals(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function formatKm(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0';
}

export function ProfitCalculatorPage(): React.ReactElement {
  const [inputs, setInputs] = useState<CarCommissionInputs>(() =>
    searchParamsToInputs(typeof window !== 'undefined' ? window.location.search : ''),
  );
  const [copied, setCopied] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);

  // Sync inputs to the shareable URL without reloading the page.
  useMemo(() => {
    if (typeof window === 'undefined' || !window.history) return;
    const currentParams = new URLSearchParams(window.location.search);
    const nextParams = inputsToSearchParams(inputs);
    const nextString = nextParams.toString();
    if (currentParams.toString() !== nextString) {
      const newUrl = `${window.location.pathname}?${nextString}`;
      window.history.replaceState({}, '', newUrl);
    }
  }, [inputs]);

  const results: CarCommissionResults = useMemo(() => computeCarCommission(inputs), [inputs]);

  const handleInputChange = useCallback(
    (key: keyof CarCommissionInputs, value: string) => {
      const parsed = Number(value);
      setInputs((prev) => ({ ...prev, [key]: Number.isFinite(parsed) ? Math.max(0, parsed) : prev[key] }));
    },
    [],
  );

  const handleReset = useCallback(() => {
    setInputs({ ...DEFAULT_CAR_COMMISSION_INPUTS });
    setCopied(false);
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState({}, '', CALC_PATH);
    }
  }, []);

  const fieldValue = useCallback(
    (key: keyof CarCommissionInputs) => String(inputs[key]),
    [inputs],
  );

  // --- Export helpers -------------------------------------------------------

  const buildCsvRows = useCallback((): string => {
    const lines: string[] = [];
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    lines.push(['Field', 'Value'].map(escape).join(','));
    const add = (label: string, value: string | number) => {
      const rendered = typeof value === 'number' ? clampDecimals(value).toString() : String(value);
      lines.push([escape(label), escape(rendered)].join(','));
    };
    lines.push(['Section', ''].map(escape).join(','));
    add('Booking Amount', inputs.bookingAmount);
    add('Tax Amount', inputs.taxAmount);
    add('Total Distance (KM)', inputs.distanceKm);
    add('Vehicle Mileage (KM/L)', inputs.mileageKmPerL);
    add('Fuel Price (₹/L)', inputs.fuelPricePerLitre);
    add('Driver Allowance', inputs.driverAllowance);
    add('Toll Charges', inputs.tollCharges);
    add('Parking Charges', inputs.parkingCharges);
    add('Cleaning Expenses', inputs.cleaningExpenses);
    add('Other Expenses', inputs.otherExpenses);
    add('Overhead Allocation', inputs.overheadAllocation);
    lines.push(['', ''].map(escape).join(','));
    lines.push(['Per-KM Reserves', ''].map(escape).join(','));
    add('Maintenance Reserve (₹/KM)', inputs.maintenanceReservePerKm);
    add('Tyre Reserve (₹/KM)', inputs.tyreReservePerKm);
    add('Insurance / Permit Reserve (₹/KM)', inputs.insurancePermitReservePerKm);
    add('Depreciation Reserve (₹/KM)', inputs.depreciationReservePerKm);
    lines.push(['', ''].map(escape).join(','));
    lines.push(['Results', ''].map(escape).join(','));
    add('Fuel Cost', results.fuelCost);
    add('Maintenance Reserve', results.maintenanceReserve);
    add('Tyre Reserve', results.tyreReserve);
    add('Insurance Reserve', results.insuranceReserve);
    add('Depreciation Reserve', results.depreciationReserve);
    add('Total Operating Expenses', results.totalOperatingExpenses);
    add('Net Booking Revenue', results.netBookingRevenue);
    add('Operating Profit', results.operatingProfit);
    add('Agent Commission %', inputs.agentCommissionPercent);
    add('Agent Commission', results.agentCommission);
    add('Retained Profit', results.retainedProfit);
    add('Profit Margin %', clampDecimals(results.profitMarginPercent));
    add('Is Loss', results.isLoss ? 'Yes' : 'No');
    lines.push(['', ''].map(escape).join(','));
    lines.push(['Generated', ''].map(escape).join(','));
    add('Calculator', escape('Samriddhi Travels — 7-Seater Profit Calculator'));
    add('URL', escape(`${window.location.origin}${CALC_PATH}`));
    return lines.join('\n');
  }, [inputs, results]);

  const downloadCsv = useCallback(() => {
    const csv = buildCsvRows();
    // UTF-8 BOM so Excel opens special characters (₹, /, etc.) correctly.
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `samriddhi-profit-calculator-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [buildCsvRows]);

  const downloadPdf = useCallback(() => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 36;
    const usableWidth = pageWidth - margin * 2;
    const PRIMARY: [number, number, number] = [11, 57, 72];

    const sectionTitle = (label: string, y: number) => {
      doc.setTextColor(...PRIMARY);
      doc.setFontSize(11.5);
      doc.setFont('helvetica', 'bold');
      doc.text(label, margin, y);
      return y + 10;
    };

    // ---- Header band ----
    doc.setFillColor(...PRIMARY);
    doc.rect(0, 0, pageWidth, 78, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Samriddhi Travels', margin, 32);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      'samriddhitravels.in · 7-Seater Car Trip Cost & Agent Commission Calculator',
      margin,
      48
    );
    doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, 48, {
      align: 'right',
    });

    // ---- Title ----
    doc.setTextColor(...PRIMARY);
    doc.setFontSize(13.5);
    doc.setFont('helvetica', 'bold');
    doc.text('7-Seater Profit Calculator — Estimate', margin, 96);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text(
      'Illustrative estimate based on figures you provided. Not an official Samriddhi Travels quotation.',
      margin,
      108,
      { maxWidth: usableWidth }
    );

    let y = 122;

    // ---- Trip Inputs section (all fields) ----
    y = sectionTitle('TRIP INPUTS (AS CONFIGURED)', y);
    const inputRows: string[][] = [];
    let currentGroup: FieldDef['group'] | null = null;
    for (const field of FIELD_DEFS) {
      if (field.group !== currentGroup) {
        currentGroup = field.group;
        inputRows.push([`--- ${GROUP_LABELS[field.group]} ---`, '', '']);
      }
      inputRows.push([field.label, String(inputs[field.key]), field.suffix]);
    }

    autoTable(doc, {
      startY: y,
      head: [['Field', 'Value', 'Unit']],
      body: inputRows,
      theme: 'striped',
      headStyles: { fillColor: [...PRIMARY], textColor: 255, fontSize: 9, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 5, textColor: [45, 55, 70] },
      columnStyles: { 1: { halign: 'right' }, 0: { cellWidth: 170 } },
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 200;
    y += 12;

    // ---- Calculation Summary section ----
    y = sectionTitle('CALCULATION SUMMARY', y);
    const netRevenue = inputs.bookingAmount - inputs.taxAmount;
    const summaryRows: [string, string][] = [
      ['Total Booking Revenue', formatINR(inputs.bookingAmount)],
      ['Less: Tax (GST)', formatINR(inputs.taxAmount)],
      ['Net Booking Revenue', formatINR(netRevenue)],
      ['Total Fuel Cost', formatINR(results.fuelCost)],
      ['Total Operating Expenses', formatINR(results.totalOperatingExpenses)],
      ['Operating Profit / (Loss)', formatINR(results.operatingProfit)],
      ['Agent Commission', formatINR(results.agentCommission)],
      ['Final Retained Profit', formatINR(results.retainedProfit)],
      ['Profit Margin (%)', `${clampDecimals(results.profitMarginPercent)}%`],
    ];

    autoTable(doc, {
      startY: y,
      head: [['Calculation', 'Amount (INR)']],
      body: summaryRows.map(([a, b]) => [a, b.replace('₹', 'Rs. ')]),
      theme: 'striped',
      headStyles: { fillColor: [...PRIMARY], textColor: 255, fontSize: 9, fontStyle: 'bold' },
      styles: { fontSize: 9, cellPadding: 6 },
      columnStyles: { 1: { halign: 'right' } },
    });

    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 200;
    y += 12;

    // ---- Loss warning ----
    if (results.isLoss) {
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(248, 113, 113);
      doc.roundedRect(margin, y, usableWidth, 22, 3, 3, 'FS');
      doc.setTextColor(153, 27, 27);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.text('LOSS WARNING', margin + 8, y + 12);
      doc.setFont('helvetica', 'normal');
      doc.text(
        'Operating profit is negative — total operating expenses exceed net booking revenue. Agent commission is ₹0 on a loss.',
        margin + 8,
        y + 24
      );
      y += 36;
    }

    // ---- Expense Breakdown section ----
    y = sectionTitle('EXPENSE BREAKDOWN', y);

    const expenseRows: [string, string, string][] = [
      ['Fuel Cost', formatINR(results.fuelCost), `(Distance ${formatKm(inputs.distanceKm)} KM ÷ Mileage ${formatKm(inputs.mileageKmPerL)} KM/L) × ₹${clampDecimals(inputs.fuelPricePerLitre)}/L`],
      ['Driver Allowance', formatINR(inputs.driverAllowance), 'Flat expense'],
      ['Toll Charges', formatINR(inputs.tollCharges), 'Flat expense'],
      ['Parking Charges', formatINR(inputs.parkingCharges), 'Flat expense'],
      ['Maintenance Reserve', formatINR(results.maintenanceReserve), `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.maintenanceReservePerKm)}/KM`],
      ['Tyre Reserve', formatINR(results.tyreReserve), `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.tyreReservePerKm)}/KM`],
      ['Insurance / Permit Reserve', formatINR(results.insuranceReserve), `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.insurancePermitReservePerKm)}/KM`],
      ['Depreciation Reserve', formatINR(results.depreciationReserve), `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.depreciationReservePerKm)}/KM`],
      ['Cleaning Expenses', formatINR(inputs.cleaningExpenses), 'Flat expense'],
      ['Other Expenses', formatINR(inputs.otherExpenses), 'Flat expense'],
      ['Overhead Allocation', formatINR(inputs.overheadAllocation), 'Flat expense'],
    ];

    autoTable(doc, {
      startY: y,
      head: [['Expense', 'Amount (INR)', 'Basis / Calculation']],
      body: expenseRows.map(([a, b, c]) => [a, b.replace('₹', 'Rs. '), c]),
      theme: 'striped',
      headStyles: { fillColor: [...PRIMARY], textColor: 255, fontSize: 8.5, fontStyle: 'bold' },
      styles: { fontSize: 8, cellPadding: 5 },
      columnStyles: { 1: { halign: 'right' }, 0: { cellWidth: 140 } },
    });

    const endY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 200;

    // ---- Footer / disclaimer ----
    const footerY = Math.min(endY + 20, pageHeight - 52);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'italic');
    doc.setTextColor(120, 120, 120);
    const disclaimer =
      'Disclaimer: This estimate depends entirely on figures you provide. Mileage, fuel price, reserves, ' +
      'tax, and commission are editable illustrative defaults — they are not official Samriddhi Travels ' +
      'rates and do not constitute a quotation, invoice, or commission ledger entry. No booking, customer, ' +
      'vehicle, agent, or financial record is created or modified by this calculator.';
    const split = doc.splitTextToSize(disclaimer, usableWidth);
    doc.text(split, margin, footerY + 10);

    doc.save(`samriddhi-profit-calculator-${new Date().toISOString().slice(0, 10)}.pdf`);
  }, [inputs, results]);

  // --- Share ----------------------------------------------------------------

  const shareUrl = useMemo(
    () => `${window.location.origin}${CALC_PATH}?${inputsToSearchParams(inputs).toString()}`,
    [inputs],
  );

  const handleCopyLink = useCallback(() => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [shareUrl]);

  const handleShare = useCallback(async () => {
    const text = 'Samriddhi Travels — 7-Seater Profit Calculator Estimate';
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: text, text, url: shareUrl });
      } else {
        await handleCopyLink();
      }
    } catch {
      // User cancelled or share not supported; ignore.
    }
  }, [shareUrl, handleCopyLink]);

  return (
    <section className="min-h-screen bg-[var(--st-canvas)] text-slate-900">
      {/* Header */}
      <header className="border-b border-amber-900/10 bg-[var(--st-canvas)]/80 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[var(--st-primary)] flex items-center justify-center text-white font-bold text-xs">
              C
            </div>
            <div>
              <h1 className="font-serif-display text-lg font-bold text-[var(--st-secondary)] tracking-tight">
                7-Seater Profit Calculator
              </h1>
              <p className="text-[11px] text-slate-500 font-medium">
                Public estimate tool · samriddhitravels.in · No login required
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" /> Reset
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
            >
              Print
            </button>
            <button
              type="button"
              onClick={downloadPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> PDF
            </button>
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition-colors"
            >
              <FileText className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 transition-colors"
            >
              <Link className="w-3.5 h-3.5" /> Share Link
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Inputs */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-4 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--st-primary)]" />
                Enter Trip Details
              </h2>

              <div className="space-y-3">
                {(
                  [
                    { key: 'booking', label: 'Booking & Tax', icon: '🧾', chip: 'bg-sky-50 text-sky-700 border-sky-100', card: 'bg-sky-50/40' },
                    { key: 'distance-fuel', label: 'Distance & Fuel', icon: '⛽', chip: 'bg-orange-50 text-orange-700 border-orange-100', card: 'bg-orange-50/30' },
                    { key: 'expenses', label: 'Flat Expenses', icon: '💸', chip: 'bg-rose-50 text-rose-700 border-rose-100', card: 'bg-rose-50/30' },
                    { key: 'reserves-per-km', label: 'Per-KM Reserves', icon: '🛡️', chip: 'bg-emerald-50 text-emerald-700 border-emerald-100', card: 'bg-emerald-50/30' },
                    { key: 'financial', label: 'Agent Commission', icon: '🤝', chip: 'bg-indigo-50 text-indigo-700 border-indigo-100', card: 'bg-indigo-50/30' },
                  ] as const
                ).map((group) => {
                  const fields = FIELD_DEFS.filter((f) => f.group === group.key);
                  if (fields.length === 0) return null;
                  return (
                    <div key={group.key} className={`rounded-xl border border-slate-100 ${group.card} p-3`}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${group.chip}`}>
                          <span aria-hidden="true">{group.icon}</span>
                          {group.label}
                        </span>
                        <span className="text-[10px] text-slate-400">{fields.length} field{fields.length === 1 ? '' : 's'}</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {fields.map((field) => {
                          const isInvalidMileage =
                            results.invalidMileage && field.key === 'mileageKmPerL';
                          return (
                            <div key={field.key} className="space-y-1.5">
                              <label className="flex items-center justify-between text-[10px] sm:text-xs font-medium text-slate-600">
                                <span className="truncate pr-1">{field.label}</span>
                                <span className="text-[var(--st-primary)] font-semibold shrink-0">{field.suffix}</span>
                              </label>
                              <div className="relative w-full">
                                <input
                                  type="text"
                                  value={fieldValue(field.key)}
                                  onChange={(e) => handleInputChange(field.key, e.target.value)}
                                  placeholder={field.placeholder}
                                  className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-200 focus:ring-2 focus:ring-[var(--st-primary)]/40 focus:border-[var(--st-primary)] bg-white text-slate-900 transition-all outline-none"
                                  spellCheck={false}
                                  autoComplete="off"
                                  inputMode="decimal"
                                />
                                {isInvalidMileage && (
                                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-red-500 font-medium">
                                    Invalid
                                  </span>
                                )}
                              </div>
                              {field.hint && (
                                <p className="text-[9px] sm:text-[10px] text-slate-400 leading-tight">{field.hint}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">All inputs editable · illustrative defaults</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-100">
                  Live calculation
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                </span>
              </div>
            </div>
          </div>

          {/* Right: Results dashboard */}
          <div className="lg:col-span-7 space-y-6">
            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-2">
              {[
                {
                  label: 'Total Booking Revenue',
                  value: formatINR(inputs.bookingAmount),
                  icon: '₹',
                  bg: 'bg-sky-50',
                  border: 'border-sky-100',
                  iconBg: 'bg-sky-100 text-sky-700',
                  valueColor: 'text-sky-900',
                },
                {
                  label: 'Total Fuel Cost',
                  value: formatINR(results.fuelCost),
                  icon: '⛽',
                  bg: 'bg-orange-50',
                  border: 'border-orange-100',
                  iconBg: 'bg-orange-100 text-orange-700',
                  valueColor: 'text-orange-900',
                },
                {
                  label: 'Total Operating Expenses',
                  value: formatINR(results.totalOperatingExpenses),
                  icon: '💸',
                  bg: 'bg-rose-50',
                  border: 'border-rose-100',
                  iconBg: 'bg-rose-100 text-rose-700',
                  valueColor: 'text-rose-900',
                },
                {
                  label: 'Operating Profit',
                  value: formatINR(results.operatingProfit),
                  icon: '📊',
                  bg: results.isLoss ? 'bg-red-50' : 'bg-emerald-50',
                  border: results.isLoss ? 'border-red-100' : 'border-emerald-100',
                  iconBg: results.isLoss ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700',
                  valueColor: results.isLoss ? 'text-red-700' : 'text-emerald-700',
                },
                {
                  label: 'Agent Commission',
                  value: formatINR(results.agentCommission),
                  icon: '🤝',
                  bg: 'bg-indigo-50',
                  border: 'border-indigo-100',
                  iconBg: 'bg-indigo-100 text-indigo-700',
                  valueColor: 'text-indigo-900',
                },
                {
                  label: 'Final Retained Profit',
                  value: formatINR(results.retainedProfit),
                  icon: '💰',
                  bg: 'bg-amber-50',
                  border: 'border-amber-100',
                  iconBg: 'bg-amber-100 text-amber-700',
                  valueColor: 'text-amber-900',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className={`rounded-xl border ${card.border} ${card.bg} p-3 sm:p-4 shadow-sm hover:shadow-md transition-shadow`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <p className="text-[10px] sm:text-xs font-semibold text-slate-600 leading-snug">{card.label}</p>
                    <span className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm shrink-0 ${card.iconBg}`}>
                      {card.icon}
                    </span>
                  </div>
                  <p className={`text-base sm:text-lg font-bold tabular-nums leading-tight ${card.valueColor}`}>
                    {card.value}
                  </p>
                </div>
              ))}
              <div className="rounded-xl border border-violet-100 bg-violet-50 p-3 sm:p-4 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <p className="text-[10px] sm:text-xs font-semibold text-slate-600 leading-snug">Profit Margin (%)</p>
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-sm shrink-0 bg-violet-100 text-violet-700">
                    %
                  </span>
                </div>
                <p className="text-base sm:text-lg font-bold tabular-nums leading-tight text-violet-900">
                  {clampDecimals(results.profitMarginPercent)}
                </p>
              </div>
            </div>

            {/* Loss warning */}
            {results.isLoss && (
              <div className="rounded-xl border border-red-100 bg-red-50 p-3 sm:p-4">
                <div className="flex items-start gap-2 sm:gap-3">
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-red-800">Loss Warning</p>
                    <p className="text-[10px] sm:text-xs text-red-700 leading-relaxed mt-0.5">
                      Operating profit is negative — total operating expenses exceed net booking revenue.
                      Agent commission is ₹0 on a loss.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Profit margin mini-note */}
            {!results.isLoss && results.netBookingRevenue > 0 && (
              <div className="rounded-xl border border-green-100 bg-green-50 p-3 sm:p-4">
                <div className="flex items-start gap-2 sm:gap-3">
                  <div className="w-4 h-4 rounded-full bg-green-100 text-green-600 flex items-center justify-center shrink-0 mt-0.5">
                    <span className="text-[10px]">✓</span>
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-green-800">Profitable Trip</p>
                    <p className="text-[10px] sm:text-xs text-green-700 leading-relaxed mt-0.5">
                      Retained profit after agent commission is positive on this estimate.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Expense breakdown table */}
            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="border-b border-slate-100 px-4 sm:px-6 py-3 flex items-center justify-between bg-gradient-to-r from-amber-50/70 to-white">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-amber-100 text-amber-700">
                    <Clipboard className="w-3.5 h-3.5 shrink-0" />
                  </span>
                  Expense Breakdown
                </h3>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-100 text-[10px] font-semibold">
                  Total: {formatINR(results.totalOperatingExpenses)}
                </span>
              </div>
              <div className="overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50/80">
                    <tr>
                      <th className="px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Expense</th>
                      <th className="px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider text-right">Amount</th>
                      <th className="px-4 py-3 text-[10px] font-semibold text-slate-500 uppercase tracking-wider text-right">Basis</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      {
                        label: 'Fuel Cost',
                        value: results.fuelCost,
                        basis: `(${formatKm(inputs.distanceKm)} KM ÷ ${formatKm(inputs.mileageKmPerL)} KM/L) × ₹${clampDecimals(inputs.fuelPricePerLitre)}/L`,
                        invalid: results.invalidMileage,
                      },
                      { label: 'Driver Allowance', value: inputs.driverAllowance, basis: 'Flat expense' },
                      { label: 'Toll Charges', value: inputs.tollCharges, basis: 'Flat expense' },
                      { label: 'Parking Charges', value: inputs.parkingCharges, basis: 'Flat expense' },
                      {
                        label: 'Maintenance Reserve',
                        value: results.maintenanceReserve,
                        basis: `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.maintenanceReservePerKm)}/KM`,
                      },
                      {
                        label: 'Tyre Reserve',
                        value: results.tyreReserve,
                        basis: `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.tyreReservePerKm)}/KM`,
                      },
                      {
                        label: 'Insurance / Permit Reserve',
                        value: results.insuranceReserve,
                        basis: `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.insurancePermitReservePerKm)}/KM`,
                      },
                      {
                        label: 'Depreciation Reserve',
                        value: results.depreciationReserve,
                        basis: `${formatKm(inputs.distanceKm)} KM × ₹${clampDecimals(inputs.depreciationReservePerKm)}/KM`,
                      },
                      { label: 'Cleaning Expenses', value: inputs.cleaningExpenses, basis: 'Flat expense' },
                      { label: 'Other Expenses', value: inputs.otherExpenses, basis: 'Flat expense' },
                      { label: 'Overhead Allocation', value: inputs.overheadAllocation, basis: 'Flat expense' },
                    ].map((row) => (
                      <tr key={row.label} className="hover:bg-amber-50/40 transition-colors">
                        <td className={`px-4 py-3 text-sm font-medium ${row.invalid ? 'text-red-600' : 'text-slate-700'}`}>
                          <span className="inline-flex items-center gap-2">
                            <span className={`w-1.5 h-1.5 rounded-full ${row.invalid ? 'bg-red-400' : 'bg-amber-400'}`} aria-hidden="true" />
                            {row.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm tabular-nums text-right font-semibold text-slate-900">
                          {formatINR(row.value)}
                        </td>
                        <td className="px-4 py-3 text-[10px] text-right text-slate-400">
                          {row.basis}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[var(--st-sand)]/50 font-bold">
                      <td className="px-4 py-3 text-sm text-slate-700">Total Operating Expenses</td>
                      <td className="px-4 py-3 text-sm tabular-nums text-right text-[var(--st-secondary)]">
                        {formatINR(results.totalOperatingExpenses)}
                      </td>
                      <td className="px-4 py-3 text-[10px] text-right text-slate-400">Sum of above</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Share / copy note */}
            <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 sm:p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-[10px] sm:text-xs text-amber-700 leading-relaxed">
                  Share this exact calculation by copying the link — the URL stores all your figures so anyone
                  can open the same estimate. No account needed.
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] sm:text-xs text-amber-700 font-medium">
                    {copied ? 'Link copied!' : 'Copy link'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--st-primary)] text-[var(--st-primary)] hover:bg-[var(--st-primary)] hover:text-white transition-colors"
                  >
                    <Link className="w-3 h-3 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors"
                    disabled={typeof navigator.share !== 'function' && copied}
                  >
                    <Share2 className="w-3 h-3 shrink-0" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Disclaimer banner */}
        <div className="mt-6 rounded-xl border border-amber-100/60 bg-amber-50 p-4 text-xs sm:text-sm text-amber-800/90 leading-relaxed">
          <span className="flex items-center gap-1.5 text-amber-600 font-semibold">
            <HelpCircle className="w-3.5 h-3.5 shrink-0" />
            Disclaimer
          </span>
          <span className="ml-2">
            This is a public estimation tool. All figures are editable illustrative defaults you provide —
            they are not official Samriddhi Travels rates, commission settings, or vehicle cost profiles.
            This estimate does not create or modify any booking, customer record, vehicle, agent commission
            ledger, or financial transaction, and it does not constitute an official Samriddhi Travels
            quotation.
          </span>
        </div>
      </div>
    </section>
  );
}

// Print handler — defined as a closure-free reference to keep handlers stable.
function handlePrint(): void {
  window.print();
}
