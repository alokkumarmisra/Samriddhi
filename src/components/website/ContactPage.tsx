import React, { useState } from 'react';
import { CheckCircle2, Clock, Globe, Mail, MapPin, Phone, Send } from 'lucide-react';
import { tmsApi } from '../../utils/apiClient';
import {
  parsePhoneEntries,
  validateEnquiryInput,
  type WebsiteConfig,
} from '../../utils/websiteCatalog';
import { MandalaWatermark } from './MandalaWatermark';

interface ContactPageProps {
  websiteConfig: WebsiteConfig;
  onBookNow: () => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ websiteConfig, onBookNow }) => {
  const { siteMeta, packages } = websiteConfig;
  const phoneEntries = parsePhoneEntries(siteMeta.contactPhone);

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState(packages[0]?.title || 'Char Dham Yatra');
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
  const [submittedRef, setSubmittedRef] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');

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
        package_title: destination.trim(),
        destination: destination.trim(),
        pickup_location: pickupLocation.trim() || 'Gonda / Lucknow',
        travel_date: travelDate,
        travelers,
        notes: notes.trim(),
      });
      setSubmittedRef(res.reference);
      setSubmittedMsg(res.message);
      setFullName('');
      setMobile('');
      setEmail('');
      setNotes('');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[var(--st-canvas)] text-slate-900">
      {/* Header Banner */}
      <section className="relative overflow-hidden bg-[var(--st-secondary)] text-white">
        <MandalaWatermark className="absolute -right-24 -top-20 w-80 h-80 text-amber-200/15 pointer-events-none select-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-300">
            Samriddhi Travels · Contact &amp; Lead Desk
          </p>
          <h1 className="font-serif-display text-3xl sm:text-5xl font-bold max-w-3xl leading-tight">
            Let&apos;s Plan Your Journey Together
          </h1>
          <p className="text-sm sm:text-base text-teal-100/90 max-w-2xl leading-relaxed">
            Reach out for package pricing, custom family itineraries, or direct vehicle reservations
            from Gonda, Lucknow, Ayodhya, or Delhi.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left: Agency Office & Direct Channels */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-amber-900/10 p-6 sm:p-8 space-y-6 shadow-sm">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
                Direct Travel Desk
              </p>
              <h2 className="font-serif-display text-2xl font-bold text-[var(--st-secondary)] mt-1">
                Samriddhi Travels Office
              </h2>
            </div>

            <div className="space-y-4 text-sm text-slate-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[var(--st-primary)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--st-secondary)]">Head Office</p>
                  <p className="text-slate-600">{siteMeta.officeAddress}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[var(--st-teal-mid)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--st-secondary)]">Phone &amp; WhatsApp</p>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums font-medium">
                    {phoneEntries.map((entry, idx) => (
                      <React.Fragment key={`${entry.telHref}-${idx}`}>
                        {idx > 0 && <span aria-hidden="true" className="text-slate-400">/</span>}
                        <a href={entry.telHref} className="text-slate-700 hover:text-[var(--st-primary)]">
                          {entry.display}
                        </a>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[var(--st-teal-mid)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--st-secondary)]">Booking Email</p>
                  <a href={`mailto:${siteMeta.contactEmail}`} className="text-slate-700 hover:text-[var(--st-primary)] font-medium">
                    {siteMeta.contactEmail}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Globe className="w-5 h-5 text-[var(--st-teal-mid)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--st-secondary)]">Website</p>
                  <p className="text-slate-600">samriddhitravels.in</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-[var(--st-primary)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-[var(--st-secondary)]">Desk Hours</p>
                  <p className="text-slate-600">Daily 7:00 AM – 10:00 PM · 24/7 Active Trip Support</p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-amber-900/10 space-y-2">
              <p className="text-xs text-slate-500">
                Already a team operator, driver, or returning traveller?
              </p>
              <button
                type="button"
                onClick={onBookNow}
                className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider rounded-lg bg-[var(--st-sidebar)] hover:bg-[var(--st-secondary)] text-white transition-colors"
              >
                BOOK NOW! · Launch Samriddhi Fleet App
              </button>
            </div>
          </div>
        </div>

        {/* Right: Validated Lead Enquiry Form */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-2xl border border-amber-900/10 p-6 sm:p-8 shadow-sm">
            <div className="space-y-1 mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)]">
                Free Customized Quote
              </p>
              <h2 className="font-serif-display text-2xl sm:text-3xl font-bold text-[var(--st-secondary)]">
                Send a Tour or Vehicle Enquiry
              </h2>
            </div>

            {submittedMsg && (
              <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm text-emerald-900">
                  <p className="font-mono font-semibold text-emerald-800">
                    Enquiry Reference: {submittedRef}
                  </p>
                  <p>{submittedMsg}</p>
                </div>
              </div>
            )}

            {serverError && (
              <div className="mb-5 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {serverError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Suresh Pandey"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.full_name && <p className="text-[11px] text-red-600 mt-1">{errors.full_name}</p>}
                </div>

                <div>
                  <label htmlFor="contact-mobile" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mobile / WhatsApp Number *
                  </label>
                  <input
                    id="contact-mobile"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address (Optional)
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="family@email.com"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.email && <p className="text-[11px] text-red-600 mt-1">{errors.email}</p>}
                </div>

                <div>
                  <label htmlFor="contact-pkg" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Package or Destination *
                  </label>
                  <select
                    id="contact-pkg"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  >
                    {packages.map((pkg) => (
                      <option key={pkg.id} value={pkg.title}>
                        {pkg.title} ({pkg.durationLabel})
                      </option>
                    ))}
                    <option value="Outstation Car / Tempo Traveller Rental">
                      Outstation Car / Tempo Traveller Rental
                    </option>
                    <option value="Custom Family Tour Package">Custom Family Tour Package</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="contact-pickup" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pickup City
                  </label>
                  <input
                    id="contact-pickup"
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    placeholder="Gonda / Lucknow"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="contact-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Preferred Start Date
                  </label>
                  <input
                    id="contact-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                </div>
                <div>
                  <label htmlFor="contact-travelers" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    No. of Travelers
                  </label>
                  <input
                    id="contact-travelers"
                    type="number"
                    min={1}
                    max={50}
                    value={travelers}
                    onChange={(e) => setTravelers(Number(e.target.value) || 1)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                  />
                  {errors.travelers && <p className="text-[11px] text-red-600 mt-1">{errors.travelers}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="contact-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Itinerary Preferences / Notes
                </label>
                <textarea
                  id="contact-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Share vehicle preference (Ertiga, Innova, Tempo Traveller), senior citizen pacing, or hotel expectations..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[var(--st-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 text-sm font-semibold rounded-lg bg-[var(--st-primary)] hover:bg-[var(--st-primary-hover)] text-white disabled:opacity-50 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Sending Enquiry...' : 'Submit Tour Enquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
