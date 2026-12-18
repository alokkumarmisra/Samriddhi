import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import type { AgencySettings, AuthUser, DevEmailMessage, UserRole } from '../../types/tms';
import { ROLE_LABELS } from '../../types/tms';
import { tmsApi } from '../../utils/apiClient';
import { MandalaWatermark } from '../website/MandalaWatermark';
import { PWAInstallButton } from '../../pwa/PWAInstallPrompt';

interface AuthScreenProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onBackToWebsite?: () => void;
}

type AuthTab = 'login' | 'register' | 'otp_login' | 'recover';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  darkMode,
  onToggleDark,
  onAuthenticated,
  onBackToWebsite,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [branding, setBranding] = useState<
    Pick<AgencySettings, 'agency_name' | 'logo_url' | 'contact_number' | 'email_address'> | null
  >(null);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [previewEnabled, setPreviewEnabled] = useState(false);
  const [ownerSetupRequired, setOwnerSetupRequired] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStage, setOtpStage] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [devMessages, setDevMessages] = useState<DevEmailMessage[]>([]);
  const [showInbox, setShowInbox] = useState(false);

  useEffect(() => {
    tmsApi
      .getPublicBranding()
      .then((res) => {
        setBranding(res.branding);
        setSmtpConfigured(res.smtpConfigured);
        setPreviewEnabled(res.previewLoginEnabled);
        setOwnerSetupRequired(Boolean(res.ownerSetupRequired));
        if (res.previewLoginEnabled) {
          setEmail((prev) => prev || 'alok@samriddhitravels.in');
          setPassword((prev) => prev || 'password123');
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const refreshDevInbox = async (targetEmail?: string) => {
    try {
      const res = await tmsApi.getDevInbox(targetEmail);
      setDevMessages(res.messages);
    } catch {
      // ignore
    }
  };

  const resetFormState = (nextTab: AuthTab) => {
    setTab(nextTab);
    setError('');
    setNotice('');
    setOtpStage(false);
    setOtpCode('');
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await tmsApi.login({ email, password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await tmsApi.setupOwner({ full_name: fullName, email, password });
      setOwnerSetupRequired(false);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Owner setup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await tmsApi.register({ full_name: fullName, email, password });
      setNotice(res.message);
      setOtpStage(true);
      setCooldown(res.cooldownSeconds || 60);
      if (res.deliveryMode === 'preview_inbox') {
        await refreshDevInbox(email);
        setShowInbox(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (purpose: 'login' | 'reset' | 'register') => {
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your registered email address first.');
      return;
    }
    setLoading(true);
    try {
      const res = await tmsApi.requestOtp({ email, purpose });
      setNotice(res.message);
      setOtpStage(true);
      setCooldown(res.cooldownSeconds || 60);
      if (res.deliveryMode === 'preview_inbox') {
        await refreshDevInbox(email);
        setShowInbox(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent, purpose: 'register' | 'login') => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await tmsApi.verifyOtp({ email, code: otpCode, purpose });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await tmsApi.resetPassword({ email, code: otpCode, new_password: password });
      setNotice(res.message);
      setOtpStage(false);
      setOtpCode('');
      setPassword('');
      setConfirmPassword('');
      setTab('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRolePreviewLogin = async (role: UserRole) => {
    setError('');
    setLoading(true);
    try {
      const res = await tmsApi.previewSession(role);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch role session.');
    } finally {
      setLoading(false);
    }
  };

  const teamQuickAccess: Array<{ role: UserRole; person: string; email: string }> = [
    { role: 'owner', person: 'Alok Misra', email: 'alok@samriddhitravels.in' },
    { role: 'admin', person: 'Pradeep Misra', email: 'pradeep@samriddhitravels.in' },
    { role: 'booking_manager', person: 'Narsingh', email: 'narsingh@samriddhitravels.in' },
    { role: 'accountant', person: 'Ankur', email: 'ankur@samriddhitravels.in' },
    { role: 'fleet_manager', person: 'Suraj Manorama', email: 'suraj@samriddhitravels.in' },
    { role: 'driver', person: 'Mukesh', email: 'mukesh.driver@samriddhitravels.in' },
  ];

  return (
    <div className="samriddhi-tms-app min-h-screen bg-[var(--st-canvas)] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col relative overflow-x-hidden">
      <MandalaWatermark className="hidden lg:block fixed -left-28 bottom-0 w-96 h-96 text-amber-700/10 pointer-events-none select-none" />

      <header className="sticky top-0 z-30 border-b border-amber-900/10 dark:border-slate-800 bg-[var(--st-canvas)]/95 dark:bg-slate-900/95 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {branding?.logo_url ? (
              <img
                src={branding.logo_url}
                alt={branding.agency_name}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-cover border border-amber-700/25 dark:border-slate-700 shrink-0"
              />
            ) : null}
            <div className="leading-tight min-w-0">
              <span className="block font-serif-display font-bold text-lg sm:text-xl text-[var(--st-secondary)] dark:text-white whitespace-nowrap truncate">
                {branding?.agency_name || 'Samriddhi Travels'}
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-amber-800/80 dark:text-amber-400 tracking-wide">
                samriddhitravels.in · Booking &amp; Fleet Desk
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="compact" hideOnMobile />
            {onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold rounded-lg border border-[var(--st-teal-mid)]/25 dark:border-slate-700 text-[var(--st-teal-mid)] dark:text-slate-200 hover:bg-[var(--st-teal-mid)]/5 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back to Website</span>
                <span className="sm:hidden">Website</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-amber-900/15 dark:border-slate-800 text-[var(--st-secondary)] dark:text-slate-300 hover:bg-[var(--st-sand)] dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Samriddhi Travels Overview & Role Launchers */}
        <section className="lg:col-span-6 space-y-8 pt-1">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--st-primary)] dark:text-amber-400">
              Samriddhi Travels · Gonda, UP · samriddhitravels.in
            </p>
            <h1 className="font-serif-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--st-secondary)] dark:text-white leading-tight">
              Booking Register, Fleet Dispatch &amp; Profit Ledger
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Manage domestic India family tours, website enquiries, and verified journeys across
              Gonda, Lucknow, Ayodhya, Prayagraj, Haridwar, and Nepal — complete with live route
              mapping, expense tracking, and Driver Mode.
            </p>
            <p className="text-xs font-semibold text-[var(--st-teal-mid)] dark:text-amber-300 tabular-nums">
              Booking Helpline: {branding?.contact_number || '+91 96827 98249 / +91 97183 83506'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:gap-5 border-t border-amber-900/10 dark:border-slate-800 pt-6">
            <div className="bg-[var(--st-sand)]/75 dark:bg-slate-900 rounded-xl p-4 border border-amber-900/10 dark:border-slate-800">
              <p className="text-xs font-semibold text-[var(--st-primary)] dark:text-amber-400">Live Routing</p>
              <p className="mt-1 text-sm font-bold text-[var(--st-secondary)] dark:text-slate-100">
                OpenStreetMap Corridors
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                UP, Uttarakhand &amp; Nepal mapped
              </p>
            </div>
            <div className="bg-[var(--st-sand)]/75 dark:bg-slate-900 rounded-xl p-4 border border-amber-900/10 dark:border-slate-800">
              <p className="text-xs font-semibold text-[var(--st-primary)] dark:text-amber-400">Team Access</p>
              <p className="mt-1 text-sm font-bold text-[var(--st-secondary)] dark:text-slate-100">
                6 Roles + Email OTP Auth
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                5-min TTL, single-use, server RBAC
              </p>
            </div>
            <div className="bg-[var(--st-sand)]/75 dark:bg-slate-900 rounded-xl p-4 border border-amber-900/10 dark:border-slate-800">
              <p className="text-xs font-semibold text-[var(--st-primary)] dark:text-amber-400">Profit &amp; Dues</p>
              <p className="mt-1 text-sm font-bold text-[var(--st-secondary)] dark:text-slate-100">
                Theka, Per-KM &amp; P&amp;L Ledger
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Tracks pending balances &amp; settlements
              </p>
            </div>
            <div className="bg-[var(--st-sand)]/75 dark:bg-slate-900 rounded-xl p-4 border border-amber-900/10 dark:border-slate-800">
              <p className="text-xs font-semibold text-[var(--st-primary)] dark:text-amber-400">All Devices</p>
              <p className="mt-1 text-sm font-bold text-[var(--st-secondary)] dark:text-slate-100">
                Mobile, Tablet &amp; Desktop
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Includes offline-ready Driver Mode
              </p>
            </div>
          </div>

          {previewEnabled && (
            <div className="border-t border-amber-900/10 dark:border-slate-800 pt-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif-display text-lg font-bold text-[var(--st-secondary)] dark:text-slate-100">
                  Samriddhi Travels Team Accounts
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  1-click role sign-in
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {teamQuickAccess.map((member) => (
                  <button
                    key={member.role}
                    type="button"
                    disabled={loading}
                    onClick={() => handleRolePreviewLogin(member.role)}
                    className="flex items-center justify-between px-3.5 py-2.5 text-left rounded-xl border border-amber-900/15 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[var(--st-primary)] dark:hover:border-amber-500/70 shadow-xs transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--st-secondary)] dark:text-white truncate">
                        {member.person}
                      </p>
                      <p className="text-[11px] text-[var(--st-teal-mid)] dark:text-slate-400 truncate">
                        {ROLE_LABELS[member.role]}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--st-primary)] shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Real Authentication + 6-Digit Email OTP Card */}
        <section className="lg:col-span-6 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-amber-900/15 dark:border-slate-800 rounded-2xl shadow-md overflow-hidden">
            <div className="bg-[var(--st-secondary)] text-white px-6 sm:px-8 py-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                  Samriddhi Travels · Portal Access
                </p>
                <h2 className="font-serif-display text-xl font-bold text-white">
                  {ownerSetupRequired ? 'First-Run Owner Account Setup' : 'Sign In to Booking & Fleet App'}
                </h2>
              </div>
            </div>
            <div className="p-6 sm:p-8">
            {!ownerSetupRequired && (
              <div className="flex items-center gap-1 p-1 bg-[var(--st-sand)] dark:bg-slate-800/80 rounded-lg mb-6 overflow-x-auto">
                {(
                  [
                    ['login', 'Password Login'],
                    ['otp_login', 'Email OTP'],
                    ['register', 'Register'],
                    ['recover', 'Recover'],
                  ] as [AuthTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => resetFormState(id)}
                    className={`flex-1 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      tab === id
                        ? 'bg-white dark:bg-slate-900 text-[var(--st-primary)] dark:text-white font-semibold shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-[var(--st-secondary)] dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300">
                {notice}
              </div>
            )}

            {ownerSetupRequired && (
              <form onSubmit={handleSetupOwner} className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  No active Owner account is configured yet. Create your agency Owner credentials below to secure and open the portal.
                </p>
                <div>
                  <label htmlFor="setup-owner-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Owner Full Name
                  </label>
                  <input
                    id="setup-owner-name"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Alok Misra"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label htmlFor="setup-owner-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Owner Email Address
                  </label>
                  <input
                    id="setup-owner-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alok@samriddhitravels.in"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="setup-owner-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Password (8+ chars)
                    </label>
                    <input
                      id="setup-owner-pass"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-owner-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Confirm Password
                    </label>
                    <input
                      id="setup-owner-confirm"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400 disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Creating Owner Account...' : 'Complete Owner Setup & Sign In'}
                </button>
              </form>
            )}

            {/* TAB 1: Email + Password Login */}
            {!ownerSetupRequired && tab === 'login' && (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operator@agency.in"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400 disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {/* TAB 2: Passwordless Email OTP Login */}
            {!ownerSetupRequired && tab === 'otp_login' && (
              <form onSubmit={(e) => handleVerifyOtp(e, 'login')} className="space-y-4">
                <div>
                  <label htmlFor="otp-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Registered Email Address
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="otp-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@demo-agency.in"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-amber-500"
                    />
                    <button
                      type="button"
                      disabled={loading || cooldown > 0}
                      onClick={() => handleRequestOtp('login')}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap disabled:opacity-50"
                    >
                      {cooldown > 0 ? `Resend (${cooldown}s)` : 'Send 6-Digit OTP'}
                    </button>
                  </div>
                </div>
                {otpStage && (
                  <>
                    <div>
                      <label htmlFor="login-otp-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        6-Digit Verification OTP
                      </label>
                      <input
                        id="login-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading || otpCode.length !== 6}
                      className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400 disabled:opacity-50"
                    >
                      Verify OTP & Sign In
                    </button>
                  </>
                )}
              </form>
            )}

            {/* TAB 3: Registration with Mandatory 6-Digit OTP */}
            {!ownerSetupRequired && tab === 'register' && (
              <form
                onSubmit={otpStage ? (e) => handleVerifyOtp(e, 'register') : handleRegister}
                className="space-y-4"
              >
                {!otpStage ? (
                  <>
                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Rajesh Kumar"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@agency.in"
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Password (8+ chars)
                        </label>
                        <input
                          id="reg-pass"
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Confirm Password
                        </label>
                        <input
                          id="reg-confirm"
                          type="password"
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400 flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      {loading ? 'Sending Verification OTP...' : 'Register & Send 6-Digit Email OTP'}
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Enter the 6-digit single-use OTP sent to <strong className="text-slate-900 dark:text-white">{email}</strong> to activate your account.
                    </p>
                    <div>
                      <label htmlFor="reg-otp-code" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        6-Digit Verification OTP
                      </label>
                      <input
                        id="reg-otp-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={loading || otpCode.length !== 6}
                        className="flex-1 py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 disabled:opacity-50"
                      >
                        Verify & Activate Account
                      </button>
                      <button
                        type="button"
                        disabled={cooldown > 0}
                        onClick={() => handleRequestOtp('register')}
                        className="px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-50"
                      >
                        {cooldown > 0 ? `${cooldown}s` : 'Resend'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            {/* TAB 4: Forgot Password Recovery */}
            {!ownerSetupRequired && tab === 'recover' && (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label htmlFor="rec-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Account Email
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="rec-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@demo-agency.in"
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      disabled={loading || cooldown > 0}
                      onClick={() => handleRequestOtp('reset')}
                      className="px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 whitespace-nowrap disabled:opacity-50"
                    >
                      {cooldown > 0 ? `Wait ${cooldown}s` : 'Send Recovery OTP'}
                    </button>
                  </div>
                </div>
                {otpStage && (
                  <>
                    <div>
                      <label htmlFor="rec-otp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Recovery 6-Digit OTP
                      </label>
                      <input
                        id="rec-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="rec-pass" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          New Password
                        </label>
                        <input
                          id="rec-pass"
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="rec-confirm" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Confirm New Password
                        </label>
                        <input
                          id="rec-confirm"
                          type="password"
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={loading || otpCode.length !== 6}
                      className="w-full py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-4 h-4" />
                      Reset Password
                    </button>
                  </>
                )}
              </form>
            )}

            <div className="mt-6 pt-4 border-t border-amber-900/10 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--st-teal-mid)]" />
                {smtpConfigured ? 'SMTP Live Delivery Enabled' : 'Free Local SMTP Preview Mode'}
              </span>
              {!smtpConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    refreshDevInbox();
                    setShowInbox((s) => !s);
                  }}
                  className="text-[var(--st-primary)] dark:text-amber-400 font-medium hover:underline flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {showInbox ? 'Hide Preview Inbox' : 'Open Local OTP Inbox'}
                </button>
              )}
            </div>
            </div>
          </div>

          {!smtpConfigured && showInbox && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Local Open-Source SMTP Preview Inbox
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Configure SMTP_HOST in .env for real email delivery (Brevo / Zoho / Mailpit).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => refreshDevInbox()}
                  aria-label="Refresh preview inbox"
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
              {devMessages.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No OTP emails dispatched yet. Register or request an OTP above to receive it here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {devMessages.map((msg) => (
                    <div key={msg.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{msg.to}</p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">{msg.subject}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOtpCode(msg.code)}
                        className="font-mono font-semibold text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                        title="Click to fill OTP code"
                      >
                        {msg.code}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
