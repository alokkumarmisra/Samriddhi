/**
 * Samriddhi Travels - Vehicle Rental Deal Profitability Calculator
 * Public, client-side. No TMS records created.
 * Business settings are editable only via admin unlock (local UI gate).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Calculator as CalculatorIcon, Copy, Download, FileText, HelpCircle, Link, RotateCcw } from 'lucide-react';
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
const ADMIN_SETTINGS_KEY = 'st_profit_calc_admin_settings_v1';

type AdminSettings = Pick<
  CarCommissionInputs,
  | 'includedKmPerDay'
  | 'extraKmRate'
  | 'driverDailyAllowance'
  | 'driverNightCharge'
  | 'mileageKmPerL'
  | 'fuelPricePerLitre'
  | 'maintenanceReservePerKm'
  | 'minimumTargetProfitPerDay'
  | 'negotiationBufferPercent'
  | 'gstPercent'
  | 'gstMode'
  | 'agentCommissionPercent'
>;

const ADMIN_SETTINGS_FIELDS: (keyof AdminSettings)[] = [
  'includedKmPerDay',
  'extraKmRate',
  'driverDailyAllowance',
  'driverNightCharge',
  'mileageKmPerL',
  'fuelPricePerLitre',
  'maintenanceReservePerKm',
  'minimumTargetProfitPerDay',
  'negotiationBufferPercent',
  'gstPercent',
  'gstMode',
  'agentCommissionPercent',
];

function pickAdminSettings(i: CarCommissionInputs): AdminSettings {
  return {
    includedKmPerDay: i.includedKmPerDay,
    extraKmRate: i.extraKmRate,
    driverDailyAllowance: i.driverDailyAllowance,
    driverNightCharge: i.driverNightCharge,
    mileageKmPerL: i.mileageKmPerL,
    fuelPricePerLitre: i.fuelPricePerLitre,
    maintenanceReservePerKm: i.maintenanceReservePerKm,
    minimumTargetProfitPerDay: i.minimumTargetProfitPerDay,
    negotiationBufferPercent: i.negotiationBufferPercent,
    gstPercent: i.gstPercent,
    gstMode: i.gstMode,
    agentCommissionPercent: i.agentCommissionPercent,
  };
}

function loadAdminSettings(): Partial<AdminSettings> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ADMIN_SETTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<AdminSettings> = {};
    for (const k of ADMIN_SETTINGS_FIELDS) {
      const v = parsed[k];
      if (k === 'gstMode') {
        if (v === 'none' || v === 'exclusive' || v === 'inclusive') (out as any)[k] = v;
        continue;
      }
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) (out as any)[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function saveAdminSettings(settings: AdminSettings) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ADMIN_SETTINGS_KEY, JSON.stringify(settings));
}

function clampDecimals(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
function fmtKm(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '0';
}

type NumKey = { [K in keyof CarCommissionInputs]: CarCommissionInputs[K] extends number ? K : never }[keyof CarCommissionInputs];
type StrKey = { [K in keyof CarCommissionInputs]: CarCommissionInputs[K] extends string ? K : never }[keyof CarCommissionInputs];

function NumField(props: { label: string; value: number; onChange: (v: number) => void; suffix?: string; hint?: string; className?: string; min?: number; disabled?: boolean; step?: number; type?: 'text' | 'number'; readOnly?: boolean; }) {
  const inputType = props.type ?? (props.step !== undefined ? 'number' : 'text');
  const readOnly = props.readOnly || props.disabled;
  return (
    <label className={`block ${props.className || ''}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] sm:text-xs font-semibold text-slate-600">{props.label}</span>
        {props.suffix && <span className="text-[10px] font-semibold text-amber-700/90 bg-amber-50 px-1.5 py-0.5 rounded">{props.suffix}</span>}
      </div>
      <input type={inputType} inputMode="decimal" step={props.step} min={props.min ?? 0} value={String(props.value)} readOnly={readOnly} disabled={props.disabled}
        onChange={(e) => { if (readOnly) return; const raw = e.target.value.trim(); if (raw === '') { props.onChange(props.min ?? 0); return; } const n = Number(raw); const min = props.min ?? 0; props.onChange(Number.isFinite(n) ? Math.max(min, n) : min); }}
        className={`w-full px-3 py-2.5 text-sm rounded-xl border outline-none transition-shadow ${readOnly ? 'bg-slate-50 text-slate-600 cursor-default border-slate-200' : 'bg-white border-slate-200 hover:border-slate-300 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-400'}`} />
      {props.hint && <span className="block mt-1.5 text-[10px] text-slate-400 leading-relaxed">{props.hint}</span>}
    </label>
  );
}

function SectionCard(props: { title: string; subtitle?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="bg-white/95 rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)] p-4 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap pb-1 border-b border-slate-100">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">{props.title}</h2>
          {props.subtitle && <p className="text-[11px] sm:text-xs text-slate-500 mt-1">{props.subtitle}</p>}
        </div>
        {props.right}
      </div>
      {props.children}
    </div>
  );
}

function Stat(props: { label: string; value: string; tone?: 'neutral' | 'good' | 'bad' | 'warn'; sub?: string }) {
  const tone = props.tone || 'neutral';
  const cls = tone === 'good' ? 'bg-gradient-to-br from-emerald-50 to-white border-emerald-200/70 text-emerald-900'
    : tone === 'bad' ? 'bg-gradient-to-br from-red-50 to-white border-red-200/70 text-red-900'
    : tone === 'warn' ? 'bg-gradient-to-br from-amber-50 to-white border-amber-200/70 text-amber-900'
    : 'bg-gradient-to-br from-slate-50 to-white border-slate-200/80 text-slate-900';
  return (
    <div className={`rounded-xl border p-3.5 shadow-sm ${cls}`}>
      <p className="text-[10px] sm:text-xs font-medium opacity-75 leading-tight">{props.label}</p>
      <p className="mt-1.5 text-lg sm:text-xl font-bold tabular-nums tracking-tight">{props.value}</p>
      {props.sub && <p className="mt-1 text-[10px] opacity-70 leading-relaxed">{props.sub}</p>}
    </div>
  );
}

export function ProfitCalculatorPage(): React.ReactElement {
  const [inputs, setInputs] = useState<CarCommissionInputs>(() => {
    const base = searchParamsToInputs(typeof window !== 'undefined' ? window.location.search : '');
    const admin = loadAdminSettings();
    return { ...base, ...admin, customExpenses: base.customExpenses || [] };
  });
  const [copied, setCopied] = useState(false);
  const [counterOffer, setCounterOffer] = useState<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    const next = inputsToSearchParams(inputs).toString();
    if (new URLSearchParams(window.location.search).toString() !== next) window.history.replaceState({}, '', `${window.location.pathname}?${next}`);
  }, [inputs]);

  useEffect(() => {
    // Persist business settings locally for convenience.
    saveAdminSettings(pickAdminSettings(inputs));
  }, [inputs]);

  const results: CarCommissionResults = useMemo(() => computeCarCommission(inputs), [inputs]);

  const setNum = useCallback(<K extends NumKey>(key: K, value: number) => {
    setInputs((prev) => ({ ...prev, [key]: Math.max(0, value) }));
  }, []);

  const handleReset = useCallback(() => {
    const admin = loadAdminSettings();
    setInputs({ ...DEFAULT_CAR_COMMISSION_INPUTS, ...admin, customExpenses: [] });
    setCounterOffer(0);
    setCopied(false);
    if (typeof window !== 'undefined' && window.history) window.history.replaceState({}, '', CALC_PATH);
  }, []);


  const shareUrl = useMemo(() => (typeof window === 'undefined' ? CALC_PATH : `${window.location.origin}${CALC_PATH}?${inputsToSearchParams(inputs).toString()}`), [inputs]);
  const handleCopyLink = useCallback(() => { if (!navigator.clipboard) return; navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }, [shareUrl]);

  const offerForEval = inputs.customerOfferAmount > 0 ? inputs.customerOfferAmount : 0;

  const counterEval = useMemo(() => {
    const offer = Math.max(0, counterOffer);
    const gstFactor = (inputs.gstMode === 'exclusive' || inputs.gstMode === 'inclusive') && inputs.gstPercent > 0 ? (1 + inputs.gstPercent / 100) : 1;
    const netOffer = inputs.gstMode === 'inclusive' && inputs.gstPercent > 0
      ? offer / gstFactor
      : (inputs.gstMode === 'exclusive' && inputs.gstPercent > 0 ? offer : offer - Math.max(0, inputs.taxAmount) - Math.max(0, inputs.refundableDeposit));
    const commissionPct = Math.max(0, Math.min(99.99, inputs.agentCommissionPercent)) / 100;
    const operatingProfit = netOffer - results.totalOperatingExpenses;
    const commission = operatingProfit > 0 ? operatingProfit * commissionPct : 0;
    const retained = operatingProfit - commission;
    const perDay = inputs.bookingDays > 0 ? retained / inputs.bookingDays : retained;
    const diff = retained - results.minimumTargetProfit;
    const achieves = offer >= results.minimumRequiredPrice;
    const status = netOffer < results.totalOperatingExpenses ? 'LOSS' : (retained < results.minimumTargetProfit ? 'BELOW TARGET' : 'TARGET MET');
    return { offer, profit: retained, perDay, diff, achieves, status };
  }, [counterOffer, results.totalOperatingExpenses, results.minimumTargetProfit, results.minimumRequiredPrice, inputs.bookingDays, inputs.gstMode, inputs.gstPercent, inputs.taxAmount, inputs.refundableDeposit, inputs.agentCommissionPercent]);

  const buildSummary = useCallback(() => {
    const lines = [
      `Samriddhi Travels - Profit Calculator`,
      `Booking Days: ${inputs.bookingDays}`,
      `Total Distance (KM): ${inputs.actualKm}`,
      `Customer Offered Amount: ${formatINR(offerForEval)}`,
      `Included KM: ${fmtKm(results.includedKm)}`,
      `Extra KM: ${fmtKm(results.extraKm)}`,
      `Fuel Expense: ${formatINR(results.fuelCost)}`,
      `Driver Allowance: ${formatINR(results.driverDailyAllowanceCost)}`,
      `Driver Night Charges: ${formatINR(results.driverNightChargeCost)}`,
      `Maintenance: ${formatINR(results.maintenanceCost)}`,
      `Total Operating Expenses: ${formatINR(results.totalOperatingExpenses)}`,
      `Break-even Price: ${formatINR(results.breakEvenPrice)}`,
      `Minimum Target Price: ${formatINR(results.minimumTargetPrice)}`,
      `Suggested Opening Quotation: ${formatINR(results.suggestedOpeningQuote)}`,
      `Actual Profit: ${formatINR(results.actualProfit)}`,
      `Profit Per Day: ${formatINR(results.profitPerDay)}`,
      `Target Profit: ${formatINR(results.minimumTargetProfit)}`,
      `Difference From Target: ${formatINR(results.profitDifferenceFromTarget)}`,
      `Recommendation: ${results.dealRecommendation}`,
      `URL: ${shareUrl}`,
    ];
    return lines.join('\n');
  }, [inputs, results, offerForEval, shareUrl]);

  const handleCopySummary = useCallback(() => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(buildSummary()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }, [buildSummary]);

  const downloadPdf = useCallback(() => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 36;
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFillColor(11, 57, 72);
    doc.rect(0, 0, pageWidth, 56, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Samriddhi Travels - Deal Profitability Calculator', margin, 32);
    doc.setTextColor(20, 20, 20);
    const rows = [
      ['Booking Days', String(inputs.bookingDays)],
      ['Total Distance (KM)', fmtKm(inputs.actualKm)],
      ['Included KM', fmtKm(results.includedKm)],
      ['Extra KM', fmtKm(results.extraKm)],
      ['Driver Nights', String(inputs.numberOfDriverNights)],
      ['Customer Offered Amount', formatINR(offerForEval)],
      ['Fuel Expense', formatINR(results.fuelCost)],
      ['Driver Allowance', formatINR(results.driverDailyAllowanceCost)],
      ['Driver Night Charges', formatINR(results.driverNightChargeCost)],
      ['Maintenance', formatINR(results.maintenanceCost)],
      ['Total Operating Expenses', formatINR(results.totalOperatingExpenses)],
      ['Break-even Price', formatINR(results.breakEvenPrice)],
      ['Minimum Target Price', formatINR(results.minimumTargetPrice)],
      ['Suggested Opening Quotation', formatINR(results.suggestedOpeningQuote)],
      ['Actual Profit', formatINR(results.actualProfit)],
      ['Profit Per Day', formatINR(results.profitPerDay)],
      ['Target Profit', formatINR(results.minimumTargetProfit)],
      ['Difference From Target', formatINR(results.profitDifferenceFromTarget)],
      ['Recommendation', results.dealRecommendation],
    ];
    autoTable(doc, { startY: 72, head: [['Field', 'Value']], body: rows, theme: 'striped', headStyles: { fillColor: [11, 57, 72] }, styles: { fontSize: 9 } });
    doc.save(`samriddhi-profit-calculator-${new Date().toISOString().slice(0, 10)}.pdf`);
  }, [inputs, results, offerForEval]);



  const status = results.dealStatus;
  const statusLabel = status === 'loss_making' ? 'LOSS-MAKING'
    : status === 'below_target' ? 'BELOW TARGET'
    : status === 'target_achieved' ? 'TARGET ACHIEVED'
    : 'ABOVE TARGET';
  const statusTone = status === 'loss_making' ? 'bad' : status === 'below_target' ? 'warn' : 'good';
  const statusBadgeCls = status === 'loss_making'
    ? 'bg-red-50 text-red-700 border-red-200'
    : status === 'below_target'
    ? 'bg-amber-50 text-amber-800 border-amber-200'
    : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  const profitTone = results.actualProfit < 0 ? 'bad' : (results.actualProfit < results.minimumTargetProfit ? 'warn' : 'good');
  const hasOffer = offerForEval > 0;
  const invalidMileage = results.invalidMileage && (inputs.actualKm > 0 || hasOffer);

  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 rounded-3xl p-5 sm:p-8 text-white border border-slate-700/60 shadow-[0_20px_60px_rgba(15,23,42,0.25)]">
        <div className="absolute inset-0 pointer-events-none opacity-40" style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, rgba(251,191,36,0.25), transparent 35%), radial-gradient(circle at 85% 30%, rgba(148,163,184,0.18), transparent 30%)' }} />
        <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-400/10 border border-amber-300/25 text-amber-200 text-[11px] font-semibold uppercase tracking-[0.18em]"><CalculatorIcon className="w-3.5 h-3.5" /> Vehicle Rental Deal Profitability</div>
          </div>
          <div className="flex flex-wrap gap-2 lg:pt-1">
            <button type="button" onClick={handleCopyLink} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 backdrop-blur-sm transition-colors"><Link className="w-3.5 h-3.5" /> {copied ? 'Copied!' : 'Copy Link'}</button>
            <button type="button" onClick={handleCopySummary} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 backdrop-blur-sm transition-colors"><Copy className="w-3.5 h-3.5" /> Copy Summary</button>
            <button type="button" onClick={downloadPdf} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 backdrop-blur-sm transition-colors"><Download className="w-3.5 h-3.5" /> PDF</button>
            <button type="button" onClick={handleReset} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-100 hover:bg-amber-400/15 transition-colors"><RotateCcw className="w-3.5 h-3.5" /> Reset</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <SectionCard title="1. Journey Details" subtitle="Only the essentials. All costs and profit update automatically.">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-start">
              <NumField label="Booking Days" type="number" step={1} min={0} value={inputs.bookingDays} onChange={(v) => { const days = Math.max(0, v); setInputs((prev) => ({ ...prev, bookingDays: days, driverNightCount: prev.driverNightCount === Math.max(0, Math.ceil(prev.bookingDays) - 1) ? Math.max(0, Math.ceil(days) - 1) : prev.driverNightCount })); }} suffix="days" hint="Number of booking days." />
              <NumField label="Driver Nights" type="number" step={1} min={0} value={inputs.numberOfDriverNights} onChange={(v) => { const n = Math.max(0, v); setInputs((prev) => ({ ...prev, numberOfDriverNights: n, driverNightCount: n })); }} suffix="nights" hint="Independent of booking days." />
              <NumField label="Total Distance (KM)" type="number" step={1} min={0} value={inputs.actualKm} onChange={(v) => setNum('actualKm', v)} suffix="KM" hint="Actual/estimated travel distance." />
              <div className="min-w-0">
                <NumField label="Customer Offered Amount" type="number" step={100} min={0} value={inputs.customerOfferAmount} onChange={(v) => setNum('customerOfferAmount', v)} suffix="₹" hint="Customer's offered/negotiated total." />
                <div className="mt-2">
                  <div className={`h-2.5 w-full rounded-full transition-colors ${!hasOffer ? 'bg-slate-200' : status === 'loss_making' ? 'bg-red-500' : status === 'below_target' ? 'bg-amber-400' : 'bg-emerald-500'}`} />
                  <p className={`mt-1 text-[10px] font-semibold ${!hasOffer ? 'text-slate-400' : status === 'loss_making' ? 'text-red-600' : status === 'below_target' ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {!hasOffer ? 'Status: Enter offer amount' : `Status: ${statusLabel}`}
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-gradient-to-r from-slate-50 to-amber-50/40 p-4">
              <p className="text-[11px] font-semibold text-slate-700 mb-2 uppercase tracking-wide">Live journey check</p>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
                <span>Included KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.includedKm)}</span></span>
                <span>Extra KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.extraKm)}</span></span>
                <span>Unused KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.unusedKm)}</span></span>
              </div>
              <p className="text-[10px] text-slate-500 mt-2">Extra KM charge is a benchmark only and is not added to the customer offer.</p>
            </div>
          </SectionCard>

          <SectionCard title="2. Expense Details" subtitle="Auto-calculated from business settings. No manual cost entry needed for normal use.">
            <div className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-50 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-xs font-semibold text-slate-800 uppercase tracking-wide">Estimated Operating Expenses</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Auto-calculated from journey and business settings</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500 uppercase tracking-wide">Total</p>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{formatINR(results.totalOperatingExpenses)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Fuel expense', value: results.fuelCost, note: inputs.useManualFuelCost ? 'Manual override (advanced)' : `(${fmtKm(inputs.actualKm)} ÷ ${fmtKm(inputs.mileageKmPerL)} × ${formatINR(inputs.fuelPricePerLitre)}/L)` },
                  { label: 'Driver allowance', value: results.driverDailyAllowanceCost, note: `${inputs.bookingDays} day(s) × ${formatINR(inputs.driverDailyAllowance)}` },
                  { label: 'Driver night charges', value: results.driverNightChargeCost, note: `${inputs.numberOfDriverNights} night(s) × ${formatINR(inputs.driverNightCharge)}` },
                  { label: 'Maintenance', value: results.maintenanceCost, note: `${fmtKm(inputs.actualKm)} KM × ${formatINR(inputs.maintenanceReservePerKm)}/KM` },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
                    <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">{item.label}</p>
                    <p className="mt-1.5 text-base font-bold tabular-nums text-slate-900">{formatINR(item.value)}</p>
                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">{item.note}</p>
                  </div>
                ))}
              </div>
              {invalidMileage && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <span className="font-semibold">Mileage assumption missing/invalid.</span> Fuel cost is treated as ₹0 until a valid mileage is set in admin business settings.
                </div>
              )}
              {(results.totalTripExpense + results.totalMaintenanceOwnershipExpense - results.maintenanceReserve + results.totalOtherExpense + results.driverOtherCost) > 0 && (
                <p className="mt-3 text-[11px] text-slate-500">Includes additional advanced expenses configured for this calculation (tolls/permits/other reserves/misc.).</p>
              )}
            </div>

            <details className="group rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden">
              <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                <div><p className="text-sm font-semibold text-slate-800">Advanced expense adjustments (optional)</p><p className="text-[11px] text-slate-500 mt-0.5">Manual overrides / extra expenses. Use only when needed.</p></div>
                <span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 group-open:hidden">Show</span><span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <NumField label="Manual Fuel Cost Override" type="number" step={100} value={inputs.manualFuelCost} onChange={(v) => setNum('manualFuelCost', v)} suffix="₹" hint="Used only when manual fuel override is enabled." />
                <label className="flex items-center gap-2 text-sm text-slate-700 self-end pb-2"><input type="checkbox" checked={inputs.useManualFuelCost} onChange={(e) => setInputs((prev) => ({ ...prev, useManualFuelCost: e.target.checked }))} className="rounded border-slate-300" />Use manual fuel cost</label>
                <NumField label="Toll Charges" value={inputs.tollCharges} onChange={(v) => setNum('tollCharges', v)} suffix="₹" />
                <NumField label="Parking Charges" value={inputs.parkingCharges} onChange={(v) => setNum('parkingCharges', v)} suffix="₹" />
                <NumField label="State Permits" value={inputs.statePermits} onChange={(v) => setNum('statePermits', v)} suffix="₹" />
                <NumField label="Other Misc. Expenses" value={inputs.otherExpenses} onChange={(v) => setNum('otherExpenses', v)} suffix="₹" />
                <NumField label="Driver Food (extra)" value={inputs.driverFoodExpenses} onChange={(v) => setNum('driverFoodExpenses', v)} suffix="₹" />
                <NumField label="Driver Accommodation (extra)" value={inputs.driverAccommodation} onChange={(v) => setNum('driverAccommodation', v)} suffix="₹" />
              </div>
              <p className="px-4 pb-4 text-[11px] text-slate-500">Advanced extras are added to total operating expenses. Core business assumptions are managed in admin settings below.</p>
            </details>

            <details className="group rounded-xl border border-amber-200/70 bg-amber-50/20 overflow-hidden">
              <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-amber-50/40 transition-colors">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Business Cost Settings</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Internal assumptions used for automatic calculations.</p>
                </div>
                <span className="text-[11px] font-medium text-amber-800/80 px-2.5 py-1 rounded-full bg-white border border-amber-200 group-open:hidden">Show</span><span className="text-[11px] font-medium text-amber-800/80 px-2.5 py-1 rounded-full bg-white border border-amber-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-4 pb-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <NumField label="Daily included KM" type="number" step={1} value={inputs.includedKmPerDay} onChange={(v) => setNum('includedKmPerDay', v)} suffix="KM/day" />
                  <NumField label="Extra KM rate" type="number" step={1} value={inputs.extraKmRate} onChange={(v) => setNum('extraKmRate', v)} suffix="₹/KM" hint="Benchmark charge; not auto-added to offer." />
                  <NumField label="Driver allowance / day" type="number" step={50} value={inputs.driverDailyAllowance} onChange={(v) => setNum('driverDailyAllowance', v)} suffix="₹/day" />
                  <NumField label="Driver night charge" type="number" step={50} value={inputs.driverNightCharge} onChange={(v) => setNum('driverNightCharge', v)} suffix="₹/night" />
                  <NumField label="Mileage" type="number" step={0.5} value={inputs.mileageKmPerL} onChange={(v) => setNum('mileageKmPerL', v)} suffix="KM/L" />
                  <NumField label="Fuel price / litre" type="number" step={1} value={inputs.fuelPricePerLitre} onChange={(v) => setNum('fuelPricePerLitre', v)} suffix="₹/L" hint="Configurable assumption (not a verified company rate)." />
                  <NumField label="Maintenance reserve" type="number" step={0.5} value={inputs.maintenanceReservePerKm} onChange={(v) => setNum('maintenanceReservePerKm', v)} suffix="₹/KM" />
                  <NumField label="Minimum target profit / day" type="number" step={100} value={inputs.minimumTargetProfitPerDay} onChange={(v) => setNum('minimumTargetProfitPerDay', v)} suffix="₹/day" />
                  <NumField label="Negotiation buffer" type="number" step={1} value={inputs.negotiationBufferPercent} onChange={(v) => setNum('negotiationBufferPercent', v)} suffix="%" hint="Added over minimum target price for suggested opening quote." />
                  <NumField label="Agent commission" type="number" step={1} value={inputs.agentCommissionPercent} onChange={(v) => setNum('agentCommissionPercent', v)} suffix="%" hint="Default 10%. Applied on positive operating profit." />
                  <NumField label="GST percentage" type="number" step={1} value={inputs.gstPercent} onChange={(v) => { const pct = Math.max(0, v); setInputs((prev) => ({ ...prev, gstPercent: pct, gstMode: pct > 0 ? (prev.gstMode === 'none' ? 'inclusive' : prev.gstMode) : 'none' })); }} suffix="%" hint="Applied on deal pricing (auto-calculated)." />
                  <label className="block">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] sm:text-xs font-medium text-slate-600">GST mode</span>
                    </div>
                    <select value={inputs.gstMode} onChange={(e) => { const mode = e.target.value as 'none' | 'exclusive' | 'inclusive'; setInputs((prev) => ({ ...prev, gstMode: mode, gstPercent: mode === 'none' ? 0 : prev.gstPercent })); }} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none">
                      <option value="none">No GST</option>
                      <option value="exclusive">GST Exclusive</option>
                      <option value="inclusive">GST Inclusive</option>
                    </select>
                    <span className="block mt-1 text-[10px] text-slate-400 leading-tight">Exclusive: GST added on top. Inclusive: GST inside offer.</span>
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">Fuel price and other assumptions are configurable. Changes are saved on this device for convenience.</p>
              </div>
            </details>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Deal & Profit Summary" subtitle="Live evaluation based on the customer's offer.">
            <div className={`rounded-2xl border p-4 sm:p-5 shadow-sm ${statusBadgeCls}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] opacity-75">Deal status</p>
                  <p className="text-xl sm:text-2xl font-bold mt-1 tracking-tight">{statusLabel}</p>
                  <p className="text-xs sm:text-sm mt-2 opacity-90">Recommendation: <span className="font-bold">{results.dealRecommendation}</span></p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] opacity-75 uppercase tracking-wide">Actual profit / day</p>
                  <p className="text-2xl font-bold tabular-nums mt-1">{formatINR(results.profitPerDay)}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Customer Offered Amount" value={formatINR(offerForEval)} tone={hasOffer ? 'neutral' : 'warn'} sub={hasOffer ? 'Actual negotiated revenue' : 'Enter customer offer'} />
              <Stat label="Total Operating Expenses" value={formatINR(results.totalOperatingExpenses)} tone="neutral" />
              <Stat label="Actual Operating Profit" value={formatINR(results.actualProfit)} tone={hasOffer ? profitTone : 'neutral'} sub={hasOffer ? `Difference from target: ${formatINR(results.profitDifferenceFromTarget)}` : 'Awaiting offer'} />
              {inputs.agentCommissionPercent > 0 && (
                <Stat label="Agent Commission" value={formatINR(results.agentCommission)} tone="warn" sub={`${fmtKm(inputs.agentCommissionPercent)}% of positive profit`} />
              )}
              {inputs.agentCommissionPercent > 0 && (
                <Stat label="Retained Profit (After Commission)" value={formatINR(results.retainedProfit)} tone={hasOffer ? (results.retainedProfit < 0 ? 'bad' : (results.retainedProfit < results.minimumTargetProfit ? 'warn' : 'good')) : 'neutral'} sub="Profit after agent commission" />
              )}
              <Stat label="Target Profit" value={formatINR(results.minimumTargetProfit)} tone="neutral" sub={`${formatINR(results.targetProfitPerDay)}/day × ${inputs.bookingDays} day(s)`} />
              <Stat label="Break-even Price" value={formatINR(results.breakEvenPrice)} tone="neutral" sub="Covers expenses only" />
              <Stat label="Minimum Target Price" value={formatINR(results.minimumTargetPrice)} tone="neutral" sub="Expenses + target profit" />
              <Stat label="Suggested Opening Quote" value={formatINR(results.suggestedOpeningQuote)} tone="good" sub={`Min target + ${fmtKm(inputs.negotiationBufferPercent)}% buffer`} />
              <Stat label="Extra KM Charge (Benchmark)" value={formatINR(results.extraKmChargeBenchmark)} tone="neutral" sub={`${fmtKm(results.extraKm)} extra KM × ${formatINR(inputs.extraKmRate)}`} />
            </div>

            <details className="group rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden">
              <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                <div><p className="text-sm font-semibold text-slate-800">Journey &amp; cost breakdown</p><p className="text-[11px] text-slate-500 mt-0.5">Included/extra KM and expense components.</p></div>
                <span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 group-open:hidden">Show</span><span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-4 pb-4 text-xs text-slate-700 space-y-1.5">
                <div className="flex justify-between"><span>Booking days</span><span className="font-semibold tabular-nums">{inputs.bookingDays}</span></div>
                <div className="flex justify-between"><span>Actual KM</span><span className="font-semibold tabular-nums">{fmtKm(inputs.actualKm)}</span></div>
                <div className="flex justify-between"><span>Included KM ({fmtKm(inputs.includedKmPerDay)}/day)</span><span className="font-semibold tabular-nums">{fmtKm(results.includedKm)}</span></div>
                <div className="flex justify-between"><span>Extra KM</span><span className="font-semibold tabular-nums">{fmtKm(results.extraKm)}</span></div>
                <div className="flex justify-between"><span>Unused KM</span><span className="font-semibold tabular-nums">{fmtKm(results.unusedKm)}</span></div>
                <div className="flex justify-between"><span>Driver nights</span><span className="font-semibold tabular-nums">{inputs.numberOfDriverNights}</span></div>
                <div className="border-t border-slate-200 my-2" />
                <div className="flex justify-between"><span>Fuel expense</span><span className="font-semibold tabular-nums">{formatINR(results.fuelCost)}</span></div>
                <div className="flex justify-between"><span>Driver allowance</span><span className="font-semibold tabular-nums">{formatINR(results.driverDailyAllowanceCost)}</span></div>
                <div className="flex justify-between"><span>Driver night charges</span><span className="font-semibold tabular-nums">{formatINR(results.driverNightChargeCost)}</span></div>
                <div className="flex justify-between"><span>Maintenance</span><span className="font-semibold tabular-nums">{formatINR(results.maintenanceCost)}</span></div>
                <div className="flex justify-between font-semibold text-slate-900 border-t border-slate-200 pt-1.5"><span>Total operating expenses</span><span className="tabular-nums">{formatINR(results.totalOperatingExpenses)}</span></div>
                {inputs.agentCommissionPercent > 0 && (
                  <>
                    <div className="flex justify-between"><span>Agent commission ({fmtKm(inputs.agentCommissionPercent)}%)</span><span className="font-semibold tabular-nums">{formatINR(results.agentCommission)}</span></div>
                    <div className="flex justify-between"><span>Retained profit (after commission)</span><span className="font-semibold tabular-nums">{formatINR(results.retainedProfit)}</span></div>
                  </>
                )}
                {inputs.gstPercent > 0 && inputs.gstMode !== 'none' && (
                  <>
                    <div className="border-t border-slate-200 my-2" />
                    <div className="flex justify-between"><span>GST ({fmtKm(inputs.gstPercent)}%, {inputs.gstMode})</span><span className="font-semibold tabular-nums">{formatINR(results.gstAmount)}</span></div>
                    <div className="flex justify-between"><span>Net revenue (ex-GST)</span><span className="font-semibold tabular-nums">{formatINR(results.netBookingRevenue)}</span></div>
                    <div className="flex justify-between"><span>Total customer payable</span><span className="font-semibold tabular-nums">{formatINR(results.totalCustomerPayable)}</span></div>
                  </>
                )}
              </div>
            </details>

            {status === 'loss_making' && hasOffer && (
              <div className="rounded-xl border border-red-100 bg-red-50 p-3 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                <p className="text-xs text-red-700"><span className="font-semibold">Loss warning:</span> The customer offer is below break-even. This deal will not cover operating expenses.</p>
              </div>
            )}
            {status === 'below_target' && hasOffer && (
              <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800"><span className="font-semibold">Below target:</span> The offer covers expenses but does not achieve the target profit of {formatINR(results.targetProfitPerDay)}/day.</p>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Negotiation Assistant" subtitle="Test a counteroffer without changing the customer's original offer.">
            <div className="space-y-3">
              <NumField label="Proposed counteroffer" type="number" step={100} min={0} value={counterOffer} onChange={(v) => setCounterOffer(Math.max(0, v))} suffix="₹" hint="Original customer offer remains unchanged above." />
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Expected profit" value={formatINR(counterEval.profit)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.profit < 0 ? 'bad' : (counterEval.profit < results.minimumTargetProfit ? 'warn' : 'good'))} />
                <Stat label="Profit / day" value={formatINR(counterEval.perDay)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.perDay < results.targetProfitPerDay ? 'warn' : 'good')} />
                <Stat label="Difference from target" value={formatINR(counterEval.diff)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.diff < 0 ? 'warn' : 'good')} />
                <Stat label="Target achieved?" value={counterEval.offer <= 0 ? '—' : (counterEval.achieves ? 'YES' : 'NO')} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.achieves ? 'good' : 'warn')} sub={counterEval.offer > 0 ? counterEval.status : undefined} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setCounterOffer(Math.ceil(results.breakEvenPrice))} className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-colors">Use break-even ({formatINR(results.breakEvenPrice)})</button>
                <button type="button" onClick={() => setCounterOffer(Math.ceil(results.minimumTargetPrice))} className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-colors">Use min target ({formatINR(results.minimumTargetPrice)})</button>
                <button type="button" onClick={() => setCounterOffer(Math.ceil(results.suggestedOpeningQuote))} className="px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors">Use opening quote ({formatINR(results.suggestedOpeningQuote)})</button>
              </div>
              <p className="text-[11px] text-slate-500">Quick suggestions are based on current expenses and admin-configured target/buffer settings.</p>
            </div>
          </SectionCard>
        </div>
      </div>

      <div className="text-[11px] sm:text-xs text-slate-500 leading-relaxed flex gap-2.5 rounded-xl border border-slate-200/70 bg-slate-50/70 px-4 py-3">
        <HelpCircle className="w-4 h-4 shrink-0 text-slate-400 mt-0.5" />
        <p><span className="font-semibold text-slate-700">Note:</span> This is a planning estimate. Fuel price and business assumptions are configurable and should be reviewed periodically. Calculations run in your browser and do not create TMS records. Extra KM charge is shown as a benchmark only and is not added to the customer offer automatically.</p>
      </div>
    </section>
  );
}
