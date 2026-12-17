import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { Volume2, LogOut, ShieldCheck, Globe, PhoneCall } from 'lucide-react';
import { auth } from '../lib/firebase';
import { playReminderChime } from '../lib/healthRanges';
import { useLanguage } from '../lib/LanguageContext';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../lib/i18n';
import {
  EMERGENCY_REGION_PRESETS,
  detectDefaultEmergencyRegion,
  getSavedCustomEmergencyNumber,
  saveCustomEmergencyNumber,
  saveEmergencyRegion,
  type EmergencyRegionCode,
} from '../lib/emergencyNumbers';
import type { AuditLog, PatientProfile, SmartwatchConnection } from '../types/health';

interface SettingsViewProps {
  profile: PatientProfile;
  connections: SmartwatchConnection[];
  auditLogs: AuditLog[];
}

export function SettingsView({ profile, connections, auditLogs }: SettingsViewProps) {
  const { t, lang, setLang } = useLanguage();
  const [regionCode, setRegionCode] = useState<EmergencyRegionCode>(() =>
    detectDefaultEmergencyRegion(lang),
  );
  const [customNumber, setCustomNumber] = useState<string>(() => getSavedCustomEmergencyNumber());

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-emerald-50">{t.settingsTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">
            {t.settingsSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          {t.signOutBtn}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          {/* Language Selection Card */}
          <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-base font-semibold text-emerald-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-400" />
              {t.languageLabel}
            </h3>
            <p className="text-xs text-emerald-300/75">
              Choose the language for buttons, voice search, spoken questions, and health explanations.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code as LanguageCode)}
                  className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                    lang === l.code
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50 font-semibold'
                      : 'border-emerald-500/20 bg-black/35 text-emerald-200 hover:bg-emerald-500/10'
                  }`}
                >
                  <div>{l.nativeName}</div>
                  <div className="text-[11px] text-emerald-300/65">{l.englishName}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Emergency Phone Number Region Card */}
          <div className="rounded-xl border border-rose-500/25 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-base font-semibold text-rose-100 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-rose-400" />
              Urgent Help Phone Number (Country)
            </h3>
            <p className="text-xs text-emerald-200/75">
              Pick your country so Urgent Help shows the right ambulance number (for example, 108 in India or 911 in USA).
            </p>
            <div className="grid grid-cols-2 gap-2">
              {EMERGENCY_REGION_PRESETS.map((preset) => (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => {
                    setRegionCode(preset.code);
                    saveEmergencyRegion(preset.code);
                  }}
                  className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                    regionCode === preset.code
                      ? 'border-rose-400 bg-rose-500/20 text-rose-50 font-semibold'
                      : 'border-emerald-500/20 bg-black/35 text-emerald-200 hover:bg-rose-500/10'
                  }`}
                >
                  <div>{preset.shortName}</div>
                  <div className="text-[11px] text-emerald-300/65 font-mono-tabular">
                    {preset.primaryNumber}
                    {preset.secondaryNumber ? ` / ${preset.secondaryNumber}` : ''}
                  </div>
                </button>
              ))}
            </div>
            <label className="block space-y-1 text-xs pt-1">
              <span className="text-emerald-200/80">Optional Extra Local Helpline (e.g. 102 or family doctor)</span>
              <input
                type="tel"
                value={customNumber}
                onChange={(e) => {
                  setCustomNumber(e.target.value);
                  saveCustomEmergencyNumber(e.target.value);
                }}
                placeholder="Leave blank if not needed"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-xs text-emerald-50 font-mono-tabular"
              />
            </label>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-base font-semibold text-emerald-100">Medicine Alarm Sound Check</h3>
            <p className="text-xs text-emerald-300/75">
              Tap below to hear the gentle chime used for your daily medicine reminders.
            </p>
            <button
              type="button"
              onClick={playReminderChime}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 px-4 py-2.5 text-sm font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-emerald-400" />
              {t.testChimeBtn}
            </button>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-base font-semibold text-emerald-100">Connected Watches & Apps</h3>
            {connections.length === 0 ? (
              <p className="text-xs text-emerald-300/65">No watches or trackers connected yet.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {connections.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-emerald-500/15 bg-black/30 p-3 flex items-center justify-between"
                  >
                    <div>
                      <p className="font-semibold text-emerald-50">{c.deviceName}</p>
                      <p className="text-[11px] text-emerald-300/65">{c.provider.replace(/_/g, ' ')}</p>
                    </div>
                    <span className="capitalize text-emerald-300/80">{c.status.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-emerald-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Account Activity Record ({profile.patientId})
            </h3>
            <span className="text-xs text-emerald-300/65">Private history</span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-emerald-300/65">No activity recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-emerald-500/15 bg-black/30 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-mono-tabular font-semibold text-emerald-200">{log.action}</p>
                    <p className="text-emerald-300/75">{log.summary}</p>
                  </div>
                  <span className="text-[11px] text-emerald-300/60 shrink-0">{log.resourceType}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
