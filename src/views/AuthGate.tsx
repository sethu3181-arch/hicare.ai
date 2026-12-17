import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Activity, FileText, Watch, Globe, Building2, User as UserIcon } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { useLanguage } from '../lib/LanguageContext';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../lib/i18n';
import type { PortalMode } from '../types/health';
import { CentralAiCore3D } from '../components/CentralAiCore3D';

interface AuthGateProps {
  portalMode: PortalMode;
  onPortalModeChange: (mode: PortalMode) => void;
}

export function AuthGate({ portalMode, onPortalModeChange }: AuthGateProps) {
  const { t, lang, setLang } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-8 items-center rounded-2xl border border-emerald-500/25 bg-[#06100d]/90 p-6 sm:p-10 shadow-2xl shadow-emerald-950/50">
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium tracking-wide text-emerald-400">
              {t.authSubtitle}
            </p>
            <label className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-black/45 px-3 py-1.5 text-xs text-emerald-100">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <select
                aria-label={t.languageLabel}
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="bg-transparent text-xs text-emerald-50 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#06100d] text-emerald-50">
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-emerald-50 text-balance">
              {portalMode === 'clinic' ? 'Hospital & Clinic Partner Portal' : t.authTitle}
            </h1>
            <p className="text-base text-emerald-100/80 leading-relaxed">
              {portalMode === 'clinic'
                ? 'Verify your hospital or clinic, receive patient appointment requests with phone numbers, upload categorized test files, and manage bills & receipts.'
                : t.authDesc}
            </p>
          </div>

          {/* Portal Role Selector: Patient App vs Hospital / Clinic Portal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <button
              type="button"
              onClick={() => onPortalModeChange('patient')}
              className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-1 ${
                portalMode === 'patient'
                  ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50'
                  : 'border-emerald-500/20 bg-black/35 text-emerald-200/80 hover:bg-emerald-500/10'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <UserIcon className="w-4 h-4 text-emerald-400" />
                Patient Login
              </div>
              <p className="text-emerald-200/75">
                Reports, medicines, BMI plan, watch numbers &amp; booking visits
              </p>
            </button>
            <button
              type="button"
              onClick={() => onPortalModeChange('clinic')}
              className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer space-y-1 ${
                portalMode === 'clinic'
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-50'
                  : 'border-emerald-500/20 bg-black/35 text-emerald-200/80 hover:bg-cyan-500/10'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Building2 className="w-4 h-4 text-cyan-300" />
                Hospital / Clinic Login
              </div>
              <p className="text-emerald-200/75">
                Verify hospital, accept requests, upload test files &amp; billing
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-emerald-200/85">
            <div className="rounded-xl border border-emerald-500/20 bg-black/30 p-3.5 space-y-1.5">
              <Watch className="w-4 h-4 text-emerald-400" />
              <p className="font-semibold text-sm text-emerald-50">{t.authCard1Title}</p>
              <p className="text-emerald-200/70">{t.authCard1Desc}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-black/30 p-3.5 space-y-1.5">
              <FileText className="w-4 h-4 text-emerald-400" />
              <p className="font-semibold text-sm text-emerald-50">{t.authCard2Title}</p>
              <p className="text-emerald-200/70">{t.authCard2Desc}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-black/30 p-3.5 space-y-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <p className="font-semibold text-sm text-emerald-50">{t.authCard3Title}</p>
              <p className="text-emerald-200/70">{t.authCard3Desc}</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className={`inline-flex items-center gap-3 rounded-xl px-6 py-3.5 text-base font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                portalMode === 'clinic'
                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  : 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400'
              }`}
            >
              <Activity className="w-5 h-5" />
              {loading
                ? t.authSigningIn
                : portalMode === 'clinic'
                  ? 'Sign in as Hospital / Clinic'
                  : t.authSignInButton}
            </button>
            <span className="text-xs text-emerald-300/70">
              {t.authFooterNote}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-500/15 bg-black/40 p-4">
          <CentralAiCore3D aiState="idle" statusLabel={t.authCoreWaiting} />
        </div>
      </div>
    </div>
  );
}
