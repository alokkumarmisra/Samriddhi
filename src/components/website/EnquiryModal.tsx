import React, { useEffect, useState } from 'react';
import { CheckCircle2, Phone, Send, X } from 'lucide-react';
import { tmsApi } from '../../utils/apiClient';
import {
  formatTelHref,
  validateEnquiryInput,
  type WebsiteConfig,
} from '../../utils/websiteCatalog';

interface EnquiryModalProps {
  open: boolean;
  initialPackageTitle?: string;
  websiteConfig: WebsiteConfig;
  onClose: () => void;
  onOpenBookingApp: () => void;
}

export const EnquiryModal: React.FC<EnquiryModalProps> = ({
  open,
  initialPackageTitle = '',
  websiteConfig,
  onClose,
  onOpenBookingApp,
}) => {
  const { packages, siteMeta } = websiteConfig;
  const telHref = formatTelHref(siteMeta.contactPhone);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState(
    initialPackageTitle || packages[0]?.title || 'Char Dham Yatra'
  );
  const [pickupLocation, setPickupLocation] = useState('Gonda / Lucknow');
  const [travelDate, setTravelDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [travelers, setTravelers] = useState(4);
  const [notes, setNotes] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [referenceNo, setReferenceNo] = useState('');

  useEffect(() => {
    if (open) {
      setDestination(initialPackageTitle || packages[0]?.title || 'Char Dham Yatra');
      setErrors({});
      setServerError('');
      setSuccessMsg('');
      setReferenceNo('');
    }
  }, [open, initialPackageTitle, packages]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    const check = validateEnquiryInput({
      full_name: fullName,
      mobile,
      email,
      destination,
      travel_date: travelDate,
      travelers,
    });
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await tmsApi.submitPublicEnquiry({
        full_name: fullName.trim(),
        mobile: mobile.trim(),
        email: email.trim(),
        package_title: initialPackageTitle || destination.trim(),
        destination: destination.trim(),
        pickup_location: pickupLocation.trim() || 'Gonda / Lucknow',
        travel_date: travelDate,
        travelers,
        notes: notes.trim(),
      });
      setReferenceNo(res.reference);
      setSuccessMsg(res.message);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enquiry-modal-title"
    >
      <div className="bg-[var(--st-canvas)] border border-amber-900/15 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 bg-[var(--st-secondary)] text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              Samriddhi Travels · Family Trip Desk
            </p>
            <h2 id="enquiry-modal-title" className="font-serif-display text-xl font-bold">
              Plan Your India Tour
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enquiry modal"
            className="p-2 rounded-lg text-teal-100 hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {successMsg ? (
            <div className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-mono font-semibold text-[var(--st-teal-mid)] uppercase tracking-wider">
                  Reference: {referenceNo}
                </p>
                <h3 className="font-serif-display text-xl font-bold text-slate-900">
                  Enquiry Logged Successfully
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{successMsg}</p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBookingApp();
                  }}
                  className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white"
                >
                  Open Booking Desk (BOOK NOW!)
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                >
                  Back to Website
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {serverError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {serverError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="modal-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="modal-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rajesh Verma"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.full_name && <p className="text-[11px] text-red-600 mt-1">{errors.full_name}</p>}
                </div>

                <div>
                  <label htmlFor="modal-mobile" className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile / WhatsApp *
                  </label>
                  <input
                    id="modal-mobile"
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={siteMeta.contactPhone}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.mobile && <p className="text-[11px] text-red-600 mt-1">{errors.mobile}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="modal-dest" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tour Package / Destination *
                  </label>
                  <select
                    id="modal-dest"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  >
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.title}>
                        {pkg.title} ({pkg.durationLabel})
                      </option>
                    ))}
                    <option value="Custom Family Tour">Custom Domestic India Package</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="modal-pickup" className="block text-xs font-semibold text-slate-700 mb-1">
                    Pickup City
                  </label>
                  <input
                    id="modal-pickup"
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder="Gonda, Lucknow, Delhi..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="modal-date" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tentative Travel Date
                  </label>
                  <input
                    id="modal-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="modal-travelers" className="block text-xs font-semibold text-slate-700 mb-1">
                    Travelers
                  </label>
                  <input
                    id="modal-travelers"
                    type="number"
                    min={1}
                    max={50}
                    value={travelers}
                    onChange={(e) => setTravelers(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.travelers && <p className="text-[11px] text-red-600 mt-1">{errors.travelers}</p>}
                </div>
                <div>
                  <label htmlFor="modal-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    id="modal-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.email && <p className="text-[11px] text-red-600 mt-1">{errors.email}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="modal-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Special Requirements (Senior Citizens, Vehicle Preference, Hotel Class)
                </label>
                <textarea
                  id="modal-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share hotel preference, wheelchair/senior comfort needs, or custom stops..."
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <a
                  href={telHref}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--st-teal-mid)] hover:text-[var(--st-primary)]"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">Call {siteMeta.contactPhone}</span>
                </a>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>{submitting ? 'Submitting...' : 'Send Tour Enquiry'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
