/**
 * Samriddhi Travels - Vehicle Rental Deal Profitability Calculator
 * Public, client-side. No TMS records created.
 * Business settings are editable only via admin unlock (local UI gate).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, BarChart, Bed, Calendar, CheckCircle, Clock, Copy, CreditCard, Calculator as CalculatorIcon, Download, DollarSign, FileText, Fuel, Handshake, HelpCircle, Link, MapPin, Minus, Moon, Percent, PieChart, Plus, RotateCcw, Send, Settings, Shield, Sliders, Square, Target, Trophy, TrendingDown, TrendingUp, User, Users, Utensils, Wallet, Wrench } from 'lucide-react';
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

// Color per icon type so each control/icon is visually distinct by category.
function iconColor(kind: string): string {
  const map: Record<string, string> = {
    fuel: 'text-amber-500',
    driver: 'text-blue-500',
    night: 'text-indigo-500',
    maintenance: 'text-emerald-500',
    total: 'text-amber-600',
    money: 'text-emerald-500',
    clock: 'text-amber-500',
    target: 'text-emerald-500',
    trending: 'text-emerald-500',
    minus: 'text-slate-400',
    users: 'text-indigo-500',
    wallet: 'text-emerald-500',
    alert: 'text-amber-500',
    send: 'text-blue-500',
    check: 'text-emerald-500',
    shield: 'text-slate-500',
    activity: 'text-slate-500',
    settings: 'text-slate-500',
    percent: 'text-violet-500',
    plus: 'text-slate-400',
    square: 'text-slate-400',
    creditcard: 'text-blue-500',
    utensils: 'text-amber-500',
    bed: 'text-indigo-500',
    filetext: 'text-slate-500',
    map: 'text-rose-500',
  };
  return map[kind] || 'text-slate-400';
}

type NumKey = { [K in keyof CarCommissionInputs]: CarCommissionInputs[K] extends number ? K : never }[keyof CarCommissionInputs];
type StrKey = { [K in keyof CarCommissionInputs]: CarCommissionInputs[K] extends string ? K : never }[keyof CarCommissionInputs];

function NumField(props: { label: string; value: number; onChange: (v: number) => void; suffix?: string; hint?: string; className?: string; min?: number; disabled?: boolean; step?: number; type?: 'text' | 'number'; readOnly?: boolean; icon?: React.ElementType; iconColor?: string; }) {
  const inputType = props.type ?? (props.step !== undefined ? 'number' : 'text');
  const readOnly = props.readOnly || props.disabled;
  return (
    <label className={`block ${props.className || ''}`}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-1.5">
          {props.icon && <props.icon className={`w-3 h-3 ${props.iconColor || 'text-slate-400'}`} />}
          <span className="text-[11px] sm:text-xs font-semibold text-slate-600">{props.label}</span>
        </div>
        {props.suffix && <span className="text-[10px] font-semibold text-amber-700/90 bg-amber-50 px-1.5 py-0.5 rounded">{props.suffix}</span>}
      </div>
      <input type={inputType} inputMode="decimal" step={props.step} min={props.min ?? 0} value={String(props.value)} readOnly={readOnly} disabled={props.disabled}
        onChange={(e) => { if (readOnly) return; const raw = e.target.value.trim(); if (raw === '') { props.onChange(props.min ?? 0); return; } const n = Number(raw); const min = props.min ?? 0; props.onChange(Number.isFinite(n) ? Math.max(min, n) : min); }}
        className={`w-full px-3 py-1.5 text-sm rounded-xl border outline-none transition-shadow ${readOnly ? 'bg-slate-50 text-slate-600 cursor-default border-slate-200' : 'bg-white border-slate-200 hover:border-slate-300 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-400'}`} />
      {props.hint && <span className="block mt-1 text-[10px] text-slate-400 leading-relaxed">{props.hint}</span>}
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

function Stat(props: { label: string; value: string; tone?: 'neutral' | 'good' | 'bad' | 'warn'; sub?: string; icon?: React.ElementType; iconColor?: string; compact?: boolean }) {
  const tone = props.tone || 'neutral';
  const cls = tone === 'good' ? 'bg-gradient-to-br from-emerald-50 to-white border-emerald-200/70 text-emerald-900'
    : tone === 'bad' ? 'bg-gradient-to-br from-red-50 to-white border-red-200/70 text-red-900'
    : tone === 'warn' ? 'bg-gradient-to-br from-amber-50 to-white border-amber-200/70 text-amber-900'
    : 'bg-gradient-to-br from-slate-50 to-white border-slate-200/80 text-slate-900';
  return (
    <div className={`rounded-xl border p-3 shadow-sm ${cls}`}>
      <div className={`flex items-center ${props.compact ? 'gap-1 mb-0.5' : 'gap-1.5 mb-1'}`}>
        {props.icon && <props.icon className={`${props.compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} ${props.iconColor || 'text-slate-400'}`} />}
        <p className={`${props.compact ? 'text-[9px] sm:text-[9px]' : 'text-[10px] sm:text-xs'} font-medium opacity-75 leading-tight`}>{props.label}</p>
      </div>
      <p className={`mt-1 ${props.compact ? 'text-base sm:text-sm' : 'text-lg sm:text-xl'} font-bold tabular-nums tracking-tight`}>{props.value}</p>
      {props.sub && <p className={`mt-1 ${props.compact ? 'text-[9px] sm:text-[9px]' : 'text-[10px]'} opacity-70 leading-relaxed`}>{props.sub}</p>}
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
      <div className="relative overflow-hidden bg-gradient-to-br from-amber-50 via-slate-50 to-amber-50 rounded-3xl p-5 sm:p-8 text-slate-900 border border-amber-100/60 shadow-[0_20px_60px_rgba(15,23,42,0.08)]">
        <div className="absolute inset-0 pointer-events-none opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, rgba(245,158,11,0.15), transparent 40%), radial-gradient(circle at 85% 30%, rgba(148,163,184,0.10), transparent 35%)' }} />
        <div className="relative flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-3 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-semibold uppercase tracking-[0.18em]"><CalculatorIcon className="w-3.5 h-3.5" /> Vehicle Rental Deal Profitability</div>
          </div>
          <div className="flex flex-wrap gap-2 lg:pt-1">
            <button type="button" onClick={handleCopyLink} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-emerald-100 bg-emerald-50 hover:bg-emerald-100 transition-colors text-emerald-700 shadow-sm"><Link className="w-3.5 h-3.5 text-emerald-600" /> {copied ? 'Copied!' : 'Copy Link'}</button>
            <button type="button" onClick={handleCopySummary} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-blue-100 bg-blue-50 hover:bg-blue-100 transition-colors text-blue-700 shadow-sm"><Copy className="w-3.5 h-3.5 text-blue-600" /> Copy Summary</button>
            <button type="button" onClick={downloadPdf} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-amber-100 bg-amber-50 hover:bg-amber-100 transition-colors text-amber-700 shadow-sm"><Download className="w-3.5 h-3.5 text-amber-600" /> PDF</button>
            <button type="button" onClick={handleReset} className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-rose-100 bg-rose-50 hover:bg-rose-100 transition-colors text-rose-700 shadow-sm"><RotateCcw className="w-3.5 h-3.5 text-rose-600" /> Reset</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <div className="grid grid-cols-4 gap-0">
            <Stat compact label="Min Target Price" icon={Target} iconColor="text-emerald-500" value={formatINR(results.minimumTargetPrice)} tone="neutral" sub="Expenses + target profit" />
            <Stat compact label="Suggested Quote" icon={Send} iconColor="text-blue-500" value={formatINR(results.suggestedOpeningQuote)} tone="good" sub={`Min target + ${fmtKm(inputs.negotiationBufferPercent)}% buffer`} />
            <Stat compact label="Total Expenses" icon={PieChart} iconColor="text-amber-600" value={formatINR(results.totalOperatingExpenses)} tone="neutral" sub="Fuel plus Driver" />
            <Stat compact label="Retained Profit" icon={Wallet} iconColor="text-emerald-500" value={formatINR(results.retainedProfit)} tone="neutral" sub="Profit after agent commission" />
          </div>
          <SectionCard title="1. Journey Details" subtitle="Only the essentials. All costs and profit update automatically.">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 items-start">
              <NumField label="Booking Days" icon={Calendar} iconColor="text-amber-500" type="number" step={1} min={0} value={inputs.bookingDays} onChange={(v) => { const days = Math.max(0, v); setInputs((prev) => ({ ...prev, bookingDays: days, driverNightCount: prev.driverNightCount === Math.max(0, Math.ceil(prev.bookingDays) - 1) ? Math.max(0, Math.ceil(days) - 1) : prev.driverNightCount })); }} suffix="days" hint="Number of booking days." />
              <NumField label="Driver Nights" icon={Moon} iconColor="text-indigo-500" type="number" step={1} min={0} value={inputs.numberOfDriverNights} onChange={(v) => { const n = Math.max(0, v); setInputs((prev) => ({ ...prev, numberOfDriverNights: n, driverNightCount: n })); }} suffix="nights" hint="Independent of booking days." />
              <NumField label="Total Distance (KM)" icon={MapPin} iconColor="text-rose-500" type="number" step={1} min={0} value={inputs.actualKm} onChange={(v) => setNum('actualKm', v)} suffix="KM" hint="Actual/estimated travel distance." />
              <div className="min-w-0">
                <NumField label="Customer Offered Amount" icon={DollarSign} iconColor="text-emerald-500" type="number" step={100} min={0} value={inputs.customerOfferAmount} onChange={(v) => setNum('customerOfferAmount', v)} suffix="₹" hint="Customer's offered/negotiated total." />
                <div className="mt-2">
                  <div className={`h-2.5 w-full rounded-full transition-colors ${!hasOffer ? 'bg-slate-200' : status === 'loss_making' ? 'bg-red-500' : status === 'below_target' ? 'bg-amber-400' : 'bg-emerald-500'}`} />
                  <p className={`mt-1 text-[10px] font-semibold ${!hasOffer ? 'text-slate-400' : status === 'loss_making' ? 'text-red-600' : status === 'below_target' ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {!hasOffer ? 'Status: Enter offer amount' : `Status: ${statusLabel}`}
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-gradient-to-r from-slate-50 to-amber-50/40 p-3">
              <p className="text-[10px] font-semibold text-slate-700 mb-1 uppercase tracking-wide">Live journey check</p>
              <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-600">
                <span className="flex items-center gap-1"><Target className="w-2.5 h-2.5 text-emerald-500" />Included KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.includedKm)}</span></span>
                <span className="flex items-center gap-1"><TrendingUp className="w-2.5 h-2.5 text-emerald-500" />Extra KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.extraKm)}</span></span>
                <span className="flex items-center gap-1"><Minus className="w-2.5 h-2.5 text-slate-400" />Unused KM: <span className="font-semibold text-slate-900 tabular-nums">{fmtKm(results.unusedKm)}</span></span>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">Extra KM charge is a benchmark only and is not added to the customer offer.</p>
            </div>
          </SectionCard>

          <SectionCard title="2. Expense Details" subtitle="Auto-calculated from business settings. No manual cost entry needed for normal use.">
            <div className="rounded-xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-slate-50 p-3 sm:p-4">
              <p className="text-xs font-semibold text-slate-800 uppercase tracking-wide mb-2">Estimated Operating Expenses</p>
              <p className="text-[11px] text-slate-500 mb-2">Auto-calculated from journey and business settings</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {[
                  { label: 'Fuel expense', icon: Fuel, color: 'text-amber-500', value: results.fuelCost, note: inputs.useManualFuelCost ? 'Manual override (advanced)' : `(${fmtKm(inputs.actualKm)} ÷ ${fmtKm(inputs.mileageKmPerL)} × ${formatINR(inputs.fuelPricePerLitre)}/L)` },
                  { label: 'Driver allowance', icon: User, color: 'text-blue-500', value: results.driverDailyAllowanceCost, note: `${inputs.bookingDays} day(s) × ${formatINR(inputs.driverDailyAllowance)}` },
                  { label: 'Driver night charges', icon: Moon, color: 'text-indigo-500', value: results.driverNightChargeCost, note: `${inputs.numberOfDriverNights} night(s) × ${formatINR(inputs.driverNightCharge)}` },
                  { label: 'Maintenance', icon: Wrench, color: 'text-emerald-500', value: results.maintenanceCost, note: `${fmtKm(inputs.actualKm)} KM × ${formatINR(inputs.maintenanceReservePerKm)}/KM` },
                  { label: 'Total operating expenses', icon: PieChart, color: 'text-amber-600', value: results.totalOperatingExpenses, note: 'Sum of above expenses' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm">
                      <div className="flex items-center gap-1 mb-1">
                        <Icon className={`w-2.5 h-2.5 ${item.color || 'text-slate-400'}`} />
                        <span className="text-[9px] font-medium text-slate-500 uppercase tracking-wide">{item.label}</span>
                      </div>
                      <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">{formatINR(item.value)}</p>
                      <p className="text-[9px] text-slate-400 mt-0.5 leading-relaxed">{item.note}</p>
                    </div>
                  );
                })}
              </div>
              {invalidMileage && (
                <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                  <span className="font-semibold">Mileage assumption missing/invalid.</span> Fuel cost is treated as ₹0 until a valid mileage is set in admin business settings.
                </div>
              )}
              {(results.totalTripExpense + results.totalMaintenanceOwnershipExpense - results.maintenanceReserve + results.totalOtherExpense + results.driverOtherCost) > 0 && (
                <p className="mt-2 text-[10px] text-slate-500">Includes additional advanced expenses configured for this calculation (tolls/permits/other reserves/misc.).</p>
              )}
            </div>

            <details className="group rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden">
              <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors">
                <div><p className="text-sm font-semibold text-slate-800">Advanced expense adjustments (optional)</p><p className="text-[11px] text-slate-500 mt-0.5">Manual overrides / extra expenses. Use only when needed.</p></div>
                <span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 group-open:hidden">Show</span><span className="text-[11px] font-medium text-slate-500 px-2.5 py-1 rounded-full bg-white border border-slate-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-3 pb-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                <NumField label="Manual Fuel Cost Override" icon={Fuel} iconColor="text-amber-500" type="number" step={100} value={inputs.manualFuelCost} onChange={(v) => setNum('manualFuelCost', v)} suffix="₹" hint="Used only when manual fuel override is enabled." />
                <label className="flex items-center gap-2 text-sm text-slate-700 self-end pb-2"><input type="checkbox" checked={inputs.useManualFuelCost} onChange={(e) => setInputs((prev) => ({ ...prev, useManualFuelCost: e.target.checked }))} className="rounded border-slate-300" />Use manual fuel cost</label>
                <NumField label="Toll Charges" icon={Shield} iconColor="text-slate-500" value={inputs.tollCharges} onChange={(v) => setNum('tollCharges', v)} suffix="₹" />
                <NumField label="Parking Charges" icon={Square} iconColor="text-slate-400" value={inputs.parkingCharges} onChange={(v) => setNum('parkingCharges', v)} suffix="₹" />
                <NumField label="State Permits" icon={FileText} iconColor="text-slate-500" value={inputs.statePermits} onChange={(v) => setNum('statePermits', v)} suffix="₹" />
                <NumField label="Other Misc. Expenses" icon={Plus} iconColor="text-slate-400" value={inputs.otherExpenses} onChange={(v) => setNum('otherExpenses', v)} suffix="₹" />
                <NumField label="Driver Food (extra)" icon={Utensils} iconColor="text-amber-500" value={inputs.driverFoodExpenses} onChange={(v) => setNum('driverFoodExpenses', v)} suffix="₹" />
                <NumField label="Driver Accommodation (extra)" icon={Bed} iconColor="text-indigo-500" value={inputs.driverAccommodation} onChange={(v) => setNum('driverAccommodation', v)} suffix="₹" />
              </div>
              <p className="px-3 pb-3 text-[10px] text-slate-500">Advanced extras are added to total operating expenses. Core business assumptions are managed in admin settings below.</p>
            </details>

            <details className="group rounded-xl border border-amber-200/70 bg-amber-50/20 overflow-hidden">
              <summary className="cursor-pointer list-none px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-amber-50/40 transition-colors">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Business Cost Settings</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Internal assumptions used for automatic calculations.</p>
                </div>
                <span className="text-[11px] font-medium text-amber-800/80 px-2.5 py-1 rounded-full bg-white border border-amber-200 group-open:hidden">Show</span><span className="text-[11px] font-medium text-amber-800/80 px-2.5 py-1 rounded-full bg-white border border-amber-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-3 pb-3 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <NumField label="Daily included KM" icon={Clock} iconColor="text-amber-500" type="number" step={1} value={inputs.includedKmPerDay} onChange={(v) => setNum('includedKmPerDay', v)} suffix="KM/day" />
                  <NumField label="Extra KM rate" icon={TrendingUp} iconColor="text-emerald-500" type="number" step={1} value={inputs.extraKmRate} onChange={(v) => setNum('extraKmRate', v)} suffix="₹/KM" hint="Benchmark charge; not auto-added to offer." />
                  <NumField label="Driver allowance / day" icon={User} iconColor="text-blue-500" type="number" step={50} value={inputs.driverDailyAllowance} onChange={(v) => setNum('driverDailyAllowance', v)} suffix="₹/day" />
                  <NumField label="Driver night charge" icon={Moon} iconColor="text-indigo-500" type="number" step={50} value={inputs.driverNightCharge} onChange={(v) => setNum('driverNightCharge', v)} suffix="₹/night" />
                  <NumField label="Mileage" icon={Activity} iconColor="text-slate-500" type="number" step={0.5} value={inputs.mileageKmPerL} onChange={(v) => setNum('mileageKmPerL', v)} suffix="KM/L" />
                  <NumField label="Fuel price / litre" icon={Fuel} iconColor="text-amber-500" type="number" step={1} value={inputs.fuelPricePerLitre} onChange={(v) => setNum('fuelPricePerLitre', v)} suffix="₹/L" hint="Configurable assumption (not a verified company rate)." />
                  <NumField label="Maintenance reserve" icon={Wrench} iconColor="text-emerald-500" type="number" step={0.5} value={inputs.maintenanceReservePerKm} onChange={(v) => setNum('maintenanceReservePerKm', v)} suffix="₹/KM" />
                  <NumField label="Minimum target profit / day" icon={Target} iconColor="text-emerald-500" type="number" step={100} value={inputs.minimumTargetProfitPerDay} onChange={(v) => setNum('minimumTargetProfitPerDay', v)} suffix="₹/day" />
                  <NumField label="Negotiation buffer" icon={Shield} iconColor="text-slate-500" type="number" step={1} value={inputs.negotiationBufferPercent} onChange={(v) => setNum('negotiationBufferPercent', v)} suffix="%" hint="Added over minimum target price for suggested opening quote." />
                  <NumField label="Agent commission" icon={Users} iconColor="text-indigo-500" type="number" step={1} value={inputs.agentCommissionPercent} onChange={(v) => setNum('agentCommissionPercent', v)} suffix="%" hint="Default 10%. Applied on positive operating profit." />
                  <NumField label="GST percentage" icon={Percent} iconColor="text-violet-500" type="number" step={1} value={inputs.gstPercent} onChange={(v) => { const pct = Math.max(0, v); setInputs((prev) => ({ ...prev, gstPercent: pct, gstMode: pct > 0 ? (prev.gstMode === 'none' ? 'inclusive' : prev.gstMode) : 'none' })); }} suffix="%" hint="Applied on deal pricing (auto-calculated)." />
                  <label className="block">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5"><Settings className="w-3 h-3 text-slate-500" /><span className="text-[11px] sm:text-xs font-medium text-slate-600">GST mode</span></div>
                    </div>
                    <select value={inputs.gstMode} onChange={(e) => { const mode = e.target.value as 'none' | 'exclusive' | 'inclusive'; setInputs((prev) => ({ ...prev, gstMode: mode, gstPercent: mode === 'none' ? 0 : prev.gstPercent })); }} className="w-full px-3 py-1.5 text-sm rounded-lg border border-slate-200 bg-white focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none">
                      <option value="none">No GST</option>
                      <option value="exclusive">GST Exclusive</option>
                      <option value="inclusive">GST Inclusive</option>
                    </select>
                    <span className="block mt-1 text-[10px] text-slate-400 leading-tight">Exclusive: GST added on top. Inclusive: GST inside offer.</span>
                  </label>
                </div>
                <p className="text-[10px] text-slate-500">Fuel price and other assumptions are configurable. Changes are saved on this device for convenience.</p>
              </div>
            </details>
          </SectionCard>
        </div>

        <div className="space-y-6">
          <SectionCard title="Deal & Profit Summary" subtitle="Live evaluation based on the customer's offer.">
            <div className={`rounded-2xl border p-3 sm:p-4 shadow-sm ${statusBadgeCls}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.16em] opacity-75">{statusTone === 'good' ? <CheckCircle className="w-2.5 h-2.5 text-emerald-500" /> : <AlertTriangle className="w-2.5 h-2.5 text-amber-500" />} Deal status</p>
                  <p className="text-lg sm:text-xl font-bold mt-0.5 tracking-tight">{statusLabel}</p>
                  <p className="text-[10px] sm:text-xs mt-1 opacity-90">Recommendation: <span className="font-bold">{results.dealRecommendation}</span></p>
                </div>
                <div className="text-right">
                  <p className="flex items-center gap-1 text-[10px] opacity-75 uppercase tracking-wide"><TrendingUp className="w-2.5 h-2.5 text-emerald-500" />Actual profit / day</p>
                  <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{formatINR(results.profitPerDay)}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Stat label="Customer Offered Amount" icon={DollarSign} iconColor="text-emerald-500" value={formatINR(offerForEval)} tone={hasOffer ? 'neutral' : 'warn'} sub={hasOffer ? 'Actual negotiated revenue' : 'Enter customer offer'} />
              <Stat label="Total Operating Expenses" icon={PieChart} iconColor="text-amber-600" value={formatINR(results.totalOperatingExpenses)} tone="neutral" />
              <Stat label="Actual Operating Profit" icon={TrendingUp} iconColor="text-emerald-500" value={formatINR(results.actualProfit)} tone={hasOffer ? profitTone : 'neutral'} sub={hasOffer ? `Difference from target: ${formatINR(results.profitDifferenceFromTarget)}` : 'Awaiting offer'} />
              {inputs.agentCommissionPercent > 0 && (
                <Stat label="Agent Commission" icon={Users} iconColor="text-indigo-500" value={formatINR(results.agentCommission)} tone="warn" sub={`${fmtKm(inputs.agentCommissionPercent)}% of positive profit`} />
              )}
              {inputs.agentCommissionPercent > 0 && (
                <Stat label="Retained Profit (After Commission)" icon={Wallet} iconColor="text-emerald-500" value={formatINR(results.retainedProfit)} tone={hasOffer ? (results.retainedProfit < 0 ? 'bad' : (results.retainedProfit < results.minimumTargetProfit ? 'warn' : 'good')) : 'neutral'} sub="Profit after agent commission" />
              )}
              <Stat label="Target Profit" icon={Target} iconColor="text-emerald-500" value={formatINR(results.minimumTargetProfit)} tone="neutral" sub={`${formatINR(results.targetProfitPerDay)}/day × ${inputs.bookingDays} day(s)`} />
              <Stat label="Break-even Price" icon={AlertTriangle} iconColor="text-amber-500" value={formatINR(results.breakEvenPrice)} tone="neutral" sub="Covers expenses only" />
              <Stat label="Minimum Target Price" icon={Target} iconColor="text-emerald-500" value={formatINR(results.minimumTargetPrice)} tone="neutral" sub="Expenses + target profit" />
              <Stat label="Suggested Opening Quote" icon={Send} iconColor="text-blue-500" value={formatINR(results.suggestedOpeningQuote)} tone="good" sub={`Min target + ${fmtKm(inputs.negotiationBufferPercent)}% buffer`} />
              <Stat label="Extra KM Charge (Benchmark)" icon={MapPin} iconColor="text-rose-500" value={formatINR(results.extraKmChargeBenchmark)} tone="neutral" sub={`${fmtKm(results.extraKm)} extra KM × ${formatINR(inputs.extraKmRate)}`} />
              {inputs.gstPercent > 0 && inputs.gstMode !== 'none' && (
                <Stat label="GST" icon={Percent} iconColor="text-violet-500" value={formatINR(results.gstAmount)} tone="neutral" sub={`${fmtKm(inputs.gstPercent)}% (${inputs.gstMode})`} />
              )}
            </div>

            <details className="group rounded-xl border border-slate-200/80 bg-slate-50/50 overflow-hidden">
              <summary className="cursor-pointer list-none px-3 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors">
                <div><p className="text-[10px] font-semibold text-slate-800">Journey &amp; cost breakdown</p><p className="text-[10px] text-slate-500 mt-0.5">Included/extra KM and expense components.</p></div>
                <span className="text-[10px] font-medium text-slate-500 px-2 py-0.5 rounded-full bg-white border border-slate-200 group-open:hidden">Show</span><span className="text-[10px] font-medium text-slate-500 px-2 py-0.5 rounded-full bg-white border border-slate-200 hidden group-open:inline">Hide</span>
              </summary>
              <div className="px-3 pb-3 text-[10px] text-slate-700 space-y-1">
                <div className="flex items-center justify-between gap-1.5"><Calendar className="w-2.5 h-2.5 text-amber-500" /><span>Booking days</span><span className="font-semibold tabular-nums">{inputs.bookingDays}</span></div>
                <div className="flex items-center justify-between gap-1.5"><MapPin className="w-2.5 h-2.5 text-rose-500" /><span>Actual KM</span><span className="font-semibold tabular-nums">{fmtKm(inputs.actualKm)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><Target className="w-2.5 h-2.5 text-emerald-500" /><span>Included KM ({fmtKm(inputs.includedKmPerDay)}/day)</span><span className="font-semibold tabular-nums">{fmtKm(results.includedKm)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><TrendingUp className="w-2.5 h-2.5 text-emerald-500" /><span>Extra KM</span><span className="font-semibold tabular-nums">{fmtKm(results.extraKm)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><Minus className="w-2.5 h-2.5 text-slate-400" /><span>Unused KM</span><span className="font-semibold tabular-nums">{fmtKm(results.unusedKm)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><Moon className="w-2.5 h-2.5 text-indigo-500" /><span>Driver nights</span><span className="font-semibold tabular-nums">{inputs.numberOfDriverNights}</span></div>
                <div className="border-t border-slate-200 my-1" />
                <div className="flex items-center justify-between gap-1.5"><Fuel className="w-2.5 h-2.5 text-amber-500" /><span>Fuel expense</span><span className="font-semibold tabular-nums">{formatINR(results.fuelCost)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><User className="w-2.5 h-2.5 text-blue-500" /><span>Driver allowance</span><span className="font-semibold tabular-nums">{formatINR(results.driverDailyAllowanceCost)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><Moon className="w-2.5 h-2.5 text-indigo-500" /><span>Driver night charges</span><span className="font-semibold tabular-nums">{formatINR(results.driverNightChargeCost)}</span></div>
                <div className="flex items-center justify-between gap-1.5"><Wrench className="w-2.5 h-2.5 text-emerald-500" /><span>Maintenance</span><span className="font-semibold tabular-nums">{formatINR(results.maintenanceCost)}</span></div>
                <div className="flex items-center justify-between gap-1.5 font-semibold text-slate-900 border-t border-slate-200 pt-1"><PieChart className="w-2.5 h-2.5 text-amber-600" /><span>Total operating expenses</span><span className="tabular-nums">{formatINR(results.totalOperatingExpenses)}</span></div>
                {inputs.agentCommissionPercent > 0 && (
                  <>
                    <div className="flex items-center justify-between gap-1.5"><Users className="w-2.5 h-2.5 text-indigo-500" /><span>Agent commission ({fmtKm(inputs.agentCommissionPercent)}%)</span><span className="font-semibold tabular-nums">{formatINR(results.agentCommission)}</span></div>
                    <div className="flex items-center justify-between gap-1.5"><Wallet className="w-2.5 h-2.5 text-emerald-500" /><span>Retained profit (after commission)</span><span className="font-semibold tabular-nums">{formatINR(results.retainedProfit)}</span></div>
                  </>
                )}
                {inputs.gstPercent > 0 && inputs.gstMode !== 'none' && (
                  <>
                    <div className="border-t border-slate-200 my-1" />
                    <div className="flex items-center justify-between gap-1.5"><Percent className="w-2.5 h-2.5 text-violet-500" /><span>GST ({fmtKm(inputs.gstPercent)}%, {inputs.gstMode})</span><span className="font-semibold tabular-nums">{formatINR(results.gstAmount)}</span></div>
                    <div className="flex items-center justify-between gap-1.5"><DollarSign className="w-2.5 h-2.5 text-emerald-500" /><span>Net revenue (ex-GST)</span><span className="font-semibold tabular-nums">{formatINR(results.netBookingRevenue)}</span></div>
                    <div className="flex items-center justify-between gap-1.5"><CreditCard className="w-2.5 h-2.5 text-blue-500" /><span>Total customer payable</span><span className="font-semibold tabular-nums">{formatINR(results.totalCustomerPayable)}</span></div>
                  </>
                )}
              </div>
            </details>

            {status === 'loss_making' && hasOffer && (
              <div className="rounded-xl border border-red-100 bg-red-50 p-2 flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 text-red-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-red-700"><span className="font-semibold">Loss warning:</span> The customer offer is below break-even. This deal will not cover operating expenses.</p>
              </div>
            )}
            {status === 'below_target' && hasOffer && (
              <div className="rounded-xl border border-amber-100 bg-amber-50 p-2 flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-amber-800"><span className="font-semibold">Below target:</span> The offer covers expenses but does not achieve the target profit of {formatINR(results.targetProfitPerDay)}/day.</p>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Negotiation Assistant" subtitle="Test a counteroffer without changing the customer's original offer.">
            <div className="space-y-3">
              <NumField label="Proposed counteroffer" icon={DollarSign} iconColor="text-emerald-500" type="number" step={100} min={0} value={counterOffer} onChange={(v) => setCounterOffer(Math.max(0, v))} suffix="₹" hint="Original customer offer remains unchanged above." />
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Expected profit" icon={TrendingUp} iconColor="text-emerald-500" value={formatINR(counterEval.profit)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.profit < 0 ? 'bad' : (counterEval.profit < results.minimumTargetProfit ? 'warn' : 'good'))} />
                <Stat label="Profit / day" icon={Clock} iconColor="text-amber-500" value={formatINR(counterEval.perDay)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.perDay < results.targetProfitPerDay ? 'warn' : 'good')} />
                <Stat label="Difference from target" icon={Minus} iconColor="text-slate-400" value={formatINR(counterEval.diff)} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.diff < 0 ? 'warn' : 'good')} />
                <Stat label="Target achieved?" icon={CheckCircle} iconColor="text-emerald-500" value={counterEval.offer <= 0 ? '—' : (counterEval.achieves ? 'YES' : 'NO')} tone={counterEval.offer <= 0 ? 'neutral' : (counterEval.achieves ? 'good' : 'warn')} sub={counterEval.offer > 0 ? counterEval.status : undefined} />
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
