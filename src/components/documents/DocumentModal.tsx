import React, { useState } from 'react';
import { Download, Mail, MessageCircle, Printer, X } from 'lucide-react';
import type { AgencySettings, Booking, Driver, Vehicle } from '../../types/tms';
import { calculateBookingPricing, computeTripDays } from '../../utils/calculations';
import { downloadBookingDocumentPDF } from '../../utils/exporters';
import { buildWhatsAppShareUrl, formatINDate, formatINR, formatIndianMobile } from '../../utils/formatters';
import { tmsApi } from '../../utils/apiClient';

interface DocumentModalProps {
  agency: AgencySettings;
  booking: Booking;
  initialType: 'quotation' | 'invoice';
  vehicle?: Vehicle | null;
  driver?: Driver | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const DocumentModal: React.FC<DocumentModalProps> = ({
  agency,
  booking,
  initialType,
  vehicle,
  driver,
  onClose,
  onSaved,
}) => {
  const [docType, setDocType] = useState<'quotation' | 'invoice'>(initialType);
  const [docNumber, setDocNumber] = useState(
    `${initialType === 'invoice' ? 'INV' : 'QTN'}-${booking.booking_number.replace('BK-', '')}`
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const days = computeTripDays(booking.journey_start_date, booking.journey_end_date);
  const pricing = calculateBookingPricing({
    pricingMode: booking.pricing_mode,
    estimatedDistanceKm: booking.estimated_distance_km,
    tripDays: days,
    perKmRate: booking.per_km_rate,
    minKmPerDay: booking.min_km_per_day,
    fixedPackageAmount: booking.fixed_package_amount,
    driverAllowance: booking.driver_allowance,
    tollAmount: booking.toll_amount,
    parkingAmount: booking.parking_amount,
    stateTaxAmount: booking.state_tax_amount,
    extraCharges: booking.extra_charges,
    discountAmount: booking.discount_amount,
    gstRate: booking.gst_rate,
    advanceAmount: booking.paid_amount,
  });

  const handleSaveAndDownload = async () => {
    setSaving(true);
    try {
      const res = await tmsApi.createDocument({ doc_type: docType, booking_id: booking.id });
      const issuedNo = res.document.doc_number;
      setDocNumber(issuedNo);
      downloadBookingDocumentPDF({
        type: docType,
        docNumber: issuedNo,
        agency,
        booking,
        vehicle,
        driver,
      });
      setSavedNotice(`Saved ${issuedNo} to history & downloaded PDF.`);
      await onSaved();
    } catch {
      downloadBookingDocumentPDF({
        type: docType,
        docNumber,
        agency,
        booking,
        vehicle,
        driver,
      });
    } finally {
      setSaving(false);
    }
  };

  const shareText = `*${agency.agency_name} — ${docType === 'invoice' ? 'Tax Invoice' : 'Travel Quotation'} (${docNumber})*\nCustomer: ${booking.customer_name}\nRoute: ${booking.pickup_location} to ${booking.destination}\nDates: ${formatINDate(booking.journey_start_date)} to ${formatINDate(booking.journey_end_date)}\nVehicle: ${vehicle ? `${vehicle.vehicle_name} (${vehicle.registration_number})` : booking.vehicle_category}\nTotal (incl. ${booking.gst_rate}% GST): ${formatINR(pricing.totalAmount)}\nPaid: ${formatINR(booking.paid_amount)} | Balance: ${formatINR(pricing.remainingBalance)}\nUPI: ${agency.upi_id}`;

  const mailtoHref = `mailto:${encodeURIComponent(booking.email || '')}?subject=${encodeURIComponent(
    `${agency.agency_name} ${docType === 'invoice' ? 'Invoice' : 'Quotation'} ${docNumber}`
  )}&body=${encodeURIComponent(shareText)}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Controls Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setDocType('quotation');
                setDocNumber(`QTN-${booking.booking_number.replace('BK-', '')}`);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md ${
                docType === 'quotation' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Quotation
            </button>
            <button
              type="button"
              onClick={() => {
                setDocType('invoice');
                setDocNumber(`INV-${booking.booking_number.replace('BK-', '')}`);
              }}
              className={`px-3 py-1 text-xs font-medium rounded-md ${
                docType === 'invoice' ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              GST Tax Invoice
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAndDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950"
            >
              <Download className="w-3.5 h-3.5" /> {saving ? 'Generating...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <a
              href={buildWhatsAppShareUrl(booking.whatsapp || booking.mobile, shareText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700"
            >
              <Mail className="w-3.5 h-3.5" /> Email
            </a>
            <button type="button" onClick={onClose} aria-label="Close document preview" className="p-1.5 text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {savedNotice && (
          <div className="px-5 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 no-print">
            {savedNotice}
          </div>
        )}

        {/* Printable Document Sheet */}
        <div className="overflow-y-auto p-6 sm:p-8 bg-white text-slate-900 space-y-6 text-xs">
          <div className="flex items-start justify-between gap-6 pb-5 border-b-2 border-slate-900">
            <div className="flex items-start gap-3">
              {agency.logo_url && (
                <img
                  src={agency.logo_url}
                  alt={agency.agency_name}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                />
              )}
              <div>
                <h2 className="text-lg font-bold text-slate-900">{agency.agency_name}</h2>
                <p className="text-slate-600 max-w-sm mt-0.5">{agency.business_address}</p>
                <p className="text-slate-600 mt-0.5 font-mono">
                  {formatIndianMobile(agency.contact_number)} · {agency.email_address}
                </p>
                {agency.gstin && <p className="font-mono font-semibold mt-0.5">GSTIN: {agency.gstin}</p>}
              </div>
            </div>
            <div className="text-right">
              <p className="text-base font-bold tracking-wide text-slate-900">
                {docType === 'invoice' ? 'TAX INVOICE' : 'QUOTATION'}
              </p>
              <p className="font-mono text-slate-600 mt-1">{docNumber}</p>
              <p className="font-mono text-slate-500">Date: {formatINDate(new Date().toISOString())}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <p className="font-semibold text-slate-500 mb-1">Bill To</p>
              <p className="text-sm font-bold text-slate-900">{booking.customer_name}</p>
              <p className="text-slate-600">{formatIndianMobile(booking.mobile)}</p>
              {booking.email && <p className="text-slate-600">{booking.email}</p>}
              <p className="font-mono text-slate-500 mt-1">Booking Ref: {booking.booking_number}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-500 mb-1">Journey & Fleet</p>
              <p className="font-semibold text-slate-900">
                {booking.pickup_location} → {booking.destination}
              </p>
              <p className="text-slate-600">
                {formatINDate(booking.journey_start_date)} {booking.journey_start_time} to {formatINDate(booking.journey_end_date)} ({days} day{days > 1 ? 's' : ''})
              </p>
              <p className="text-slate-600">
                Vehicle: {vehicle ? `${vehicle.vehicle_name} (${vehicle.registration_number})` : booking.vehicle_category}
              </p>
              {driver && <p className="text-slate-600">Driver: {driver.full_name} ({formatIndianMobile(driver.mobile)})</p>}
            </div>
          </div>

          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-slate-300 bg-slate-50">
                <th className="py-2 px-3 font-semibold">Charge Description</th>
                <th className="py-2 px-3 font-semibold text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
              <tr>
                <td className="py-2.5 px-3 font-sans">
                  {booking.pricing_mode === 'fixed_package'
                    ? `${booking.booking_type} Fixed Package (${booking.vehicle_category})`
                    : `${booking.booking_type} Hire (${pricing.billableKm} km @ ₹${booking.per_km_rate}/km, min ${booking.min_km_per_day} km/day)`}
                </td>
                <td className="py-2.5 px-3 text-right">{formatINR(pricing.baseFare)}</td>
              </tr>
              {booking.driver_allowance > 0 && (
                <tr>
                  <td className="py-2 px-3 font-sans">Driver Allowance / Bata</td>
                  <td className="py-2 px-3 text-right">{formatINR(booking.driver_allowance)}</td>
                </tr>
              )}
              {booking.toll_amount + booking.parking_amount + booking.state_tax_amount > 0 && (
                <tr>
                  <td className="py-2 px-3 font-sans">Toll, Parking & State Border Tax</td>
                  <td className="py-2 px-3 text-right">
                    {formatINR(booking.toll_amount + booking.parking_amount + booking.state_tax_amount)}
                  </td>
                </tr>
              )}
              {booking.discount_amount > 0 && (
                <tr>
                  <td className="py-2 px-3 font-sans">Discount</td>
                  <td className="py-2 px-3 text-right text-emerald-700">- {formatINR(booking.discount_amount)}</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="flex justify-end">
            <div className="w-64 space-y-1.5 font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-slate-600">Taxable Subtotal</span>
                <span>{formatINR(pricing.taxableSubtotal)}</span>
              </div>
              {booking.gst_rate > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">CGST ({(booking.gst_rate / 2).toFixed(1)}%)</span>
                    <span>{formatINR(pricing.cgstAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">SGST ({(booking.gst_rate / 2).toFixed(1)}%)</span>
                    <span>{formatINR(pricing.sgstAmount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-300 text-sm font-bold">
                <span className="font-sans">Grand Total</span>
                <span>{formatINR(pricing.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span className="font-sans">Received</span>
                <span>{formatINR(booking.paid_amount)}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900">
                <span className="font-sans">Balance Payable</span>
                <span>{formatINR(pricing.remainingBalance)}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px] text-slate-600">
            <div>
              <p className="font-semibold text-slate-900 mb-1">Bank & UPI Payment Details</p>
              <p>Bank: {agency.bank_name} · A/C: {agency.account_number}</p>
              <p>IFSC: {agency.ifsc_code} · UPI: {agency.upi_id}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 mb-1">Terms & Conditions</p>
              <p>{agency.terms_and_conditions}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
