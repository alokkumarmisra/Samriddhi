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
  const [previewEnabled, setPreviewEnabled] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('alok@samriddhitravels.in');
  const [password, setPassword] = useState('password123');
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            {branding?.logo_url ? (
              <img
                src={branding.logo_url}
                alt={branding.agency_name}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : null}
            <span className="font-display font-bold text-base whitespace-nowrap truncate">
              {branding?.agency_name || 'Samriddhi Travels'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onBackToWebsite && (
              <button
                type="button"
                onClick={onBackToWebsite}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Website
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Product Overview & Open-Source Role Launchers */}
        <section className="lg:col-span-6 space-y-8 pt-2">
          <div className="space-y-3">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Samriddhi Travels · Gonda, UP · 100% Free Open-Source Platform
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Fleet Dispatch, Booking Register & Profit Ledger
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Preloaded with Samriddhi Travels&apos; verified booking history across Gonda, Lucknow,
              Ayodhya, Prayagraj, Nepalganj, and Kathmandu — complete with Leaflet OpenStreetMap
              routing, CNG/Petrol cost tracking, partner settlements, and Driver Mode.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-5 sm:gap-6 border-t border-slate-200 dark:border-slate-800 pt-6">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Free Routing</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Leaflet + OpenStreetMap
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Gonda, UP &amp; Nepal corridors mapped
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Team Access</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                6 Roles + Email OTP Auth
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                5-min TTL, single-use, server RBAC
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Profit &amp; Dues</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Theka, Per-KM &amp; P&amp;L Ledger
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Tracks pending balances &amp; settlements
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">All Devices</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Mobile, Tablet &amp; Desktop
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Includes offline-ready Driver Mode
              </p>
            </div>
          </div>

          {previewEnabled && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                    className="flex items-center justify-between px-3.5 py-2.5 text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500 dark:hover:border-amber-500/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {member.person}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {ROLE_LABELS[member.role]}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Real Authentication + 6-Digit Email OTP Card */}
        <section className="lg:col-span-6 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg mb-6 overflow-x-auto">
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
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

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

            {/* TAB 1: Email + Password Login */}
            {tab === 'login' && (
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
            {tab === 'otp_login' && (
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
            {tab === 'register' && (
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
            {tab === 'recover' && (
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

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                {smtpConfigured ? 'SMTP Live Delivery Enabled' : 'Free Local SMTP Preview Mode'}
              </span>
              {!smtpConfigured && (
                <button
                  type="button"
                  onClick={() => {
                    refreshDevInbox();
                    setShowInbox((s) => !s);
                  }}
                  className="text-slate-800 dark:text-amber-400 font-medium hover:underline flex items-center gap-1"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {showInbox ? 'Hide Preview Inbox' : 'Open Local OTP Inbox'}
                </button>
              )}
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
