import { useEffect, useMemo, useState } from 'react';
import { PhoneCall, MapPin, ShieldAlert, ExternalLink, Copy, Check, Globe } from 'lucide-react';
import type {
  HealthMeasurement,
  MedicineSchedule,
  PatientProfile,
} from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import {
  EMERGENCY_REGION_PRESETS,
  detectDefaultEmergencyRegion,
  getEmergencyPreset,
  getSavedCustomEmergencyNumber,
  saveCustomEmergencyNumber,
  saveEmergencyRegion,
  type EmergencyRegionCode,
} from '../lib/emergencyNumbers';
import { ReadAloudButton, VoiceMicButton } from '../components/VoiceMicButton';
import { saveEmergencyRecord } from '../services/firestoreService';

interface EmergencyViewProps {
  profile: PatientProfile;
  measurements: HealthMeasurement[];
  medicines: MedicineSchedule[];
}

interface HospitalLink {
  name?: string;
  url: string;
  phone?: string;
  address?: string;
}

function sanitizeTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

const SYMPTOM_CHIPS = [
  'Chest pain or tightness',
  'Trouble breathing',
  'Feeling dizzy or faint',
  'High fever or chills',
  'Bad allergic swelling',
  'Sudden arm or leg weakness',
];

export function EmergencyView({ profile, measurements, medicines }: EmergencyViewProps) {
  const { t, lang, meta } = useLanguage();
  const [regionCode, setRegionCode] = useState<EmergencyRegionCode>(() =>
    detectDefaultEmergencyRegion(lang),
  );
  const [customNumber, setCustomNumber] = useState<string>(() => getSavedCustomEmergencyNumber());
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [symptoms, setSymptoms] = useState('');
  const [locationText, setLocationText] = useState('');
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [guidance, setGuidance] = useState<string | null>(null);
  const [hospitals, setHospitals] = useState<HospitalLink[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setRegionCode(detectDefaultEmergencyRegion(lang));
      setCustomNumber(getSavedCustomEmergencyNumber());
    };
    window.addEventListener('healthcare-emergency-change', sync);
    return () => window.removeEventListener('healthcare-emergency-change', sync);
  }, [lang]);

  const activePreset = getEmergencyPreset(regionCode);

  const latestHr = measurements.find((m) => m.metricType === 'heart_rate' || m.metricType === 'resting_heart_rate');
  const latestSpo2 = measurements.find((m) => m.metricType === 'spo2');

  const responderSummary = useMemo(() => {
    const activeMeds = medicines
      .filter((m) => m.prescriptionStatus === 'active')
      .map((m) => `${m.medicineName} (${m.dosage})`);
    return [
      `NAME: ${profile.fullName} | ID: ${profile.patientId} | Age: ${profile.age ?? 'N/A'} | Blood Group: ${profile.bloodGroup || 'Unknown'}`,
      `ALLERGIES: ${(profile.allergies ?? []).join(', ') || 'None'}`,
      `HEALTH CONDITIONS: ${(profile.existingConditions ?? []).join(', ') || 'None'}`,
      `MEDICINES TAKEN: ${activeMeds.join(', ') || 'None'}`,
      `RECENT WATCH NUMBERS: Heart Beat ${latestHr ? `${latestHr.value} ${latestHr.unit} (${latestHr.recordedAt})` : 'N/A'} | Oxygen ${latestSpo2 ? `${latestSpo2.value}% (${latestSpo2.recordedAt})` : 'N/A'}`,
      `HOW THEY FEEL NOW: ${symptoms || 'Not entered'}`,
      `FAMILY CONTACT: ${profile.emergencyContactName || 'N/A'} ${profile.emergencyContactPhone || ''}`,
    ].join('\n');
  }, [profile, medicines, latestHr, latestSpo2, symptoms]);

  const handleFindHospitals = async (useGps: boolean) => {
    setError(null);
    setSearching(true);
    let coords: { latitude: number; longitude: number } | null = null;

    if (useGps && navigator.geolocation) {
      setLocating(true);
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 8000,
          }),
        );
        coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      } catch {
        setError('Could not read your location automatically. Please type your city or neighborhood below.');
      } finally {
        setLocating(false);
      }
    }

    try {
      const res = await apiRequest<{
        guidanceMarkdown: string;
        hospitals: HospitalLink[];
      }>('/api/ai/emergency-hospitals', {
        body: {
          mode: 'emergency',
          symptoms: symptoms || 'Urgent medical check — need nearby hospital or clinic phone number',
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          locationText: locationText.trim() || undefined,
          patientContext: {
            age: profile.age,
            bloodGroup: profile.bloodGroup,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
            latestHr: latestHr ? `${latestHr.value} ${latestHr.unit}` : undefined,
            latestSpo2: latestSpo2 ? `${latestSpo2.value}%` : undefined,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });
      setGuidance(res.guidanceMarkdown);
      setHospitals(res.hospitals ?? []);

      await saveEmergencyRecord(profile.uid, {
        symptoms: symptoms || 'Emergency hospital lookup',
        locationShared: Boolean(coords),
        medicalSummary: responderSummary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to find nearby hospitals right now.');
    } finally {
      setSearching(false);
    }
  };

  const copySummary = () => {
    void navigator.clipboard.writeText(responderSummary);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Immediate Emergency Red-Flag Notice (Shown Instantly Without Waiting for AI) */}
      <div className="rounded-xl border border-rose-500/50 bg-rose-950/50 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-rose-100 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-400" />
              {t.emergencyTitle}
            </h2>
            <p className="text-sm text-rose-100/90 leading-relaxed">
              {t.emergencyBannerText}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <a
              href={sanitizeTelHref(activePreset.primaryNumber)}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-3 text-sm font-bold text-white hover:bg-rose-400 transition-colors shadow-[0_0_20px_rgba(244,63,94,0.35)]"
            >
              <PhoneCall className="w-4 h-4" />
              {activePreset.primaryLabel}
            </a>
            {activePreset.secondaryNumber && activePreset.secondaryLabel && (
              <a
                href={sanitizeTelHref(activePreset.secondaryNumber)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/60 bg-rose-900/50 px-4 py-3 text-sm font-bold text-rose-50 hover:bg-rose-500/30 transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                {activePreset.secondaryLabel}
              </a>
            )}
            {customNumber && (
              <a
                href={sanitizeTelHref(customNumber)}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-950/50 px-4 py-3 text-sm font-bold text-amber-100 hover:bg-amber-500/20"
              >
                <PhoneCall className="w-4 h-4" />
                Call {customNumber}
              </a>
            )}
            {profile.emergencyContactPhone && (
              <a
                href={sanitizeTelHref(profile.emergencyContactPhone)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-400/50 bg-black/40 px-4 py-3 text-sm font-semibold text-rose-100 hover:bg-rose-500/20"
              >
                <PhoneCall className="w-4 h-4" />
                {profile.emergencyContactName || t.callContact}: {profile.emergencyContactPhone}
              </a>
            )}
          </div>
        </div>

        {/* Country / Emergency Helpline Quick Switcher */}
        <div className="pt-3 border-t border-rose-500/25 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-rose-200/85 flex items-center gap-1.5 mr-1">
              <Globe className="w-3.5 h-3.5 text-rose-300" />
              Country Helpline:
            </span>
            {EMERGENCY_REGION_PRESETS.map((preset) => {
              const selected = preset.code === regionCode;
              return (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => {
                    setRegionCode(preset.code);
                    saveEmergencyRegion(preset.code);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    selected
                      ? 'bg-white text-rose-950'
                      : 'border border-rose-400/35 bg-black/35 text-rose-100 hover:bg-rose-500/20'
                  }`}
                >
                  {preset.shortName}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowCustomInput((v) => !v)}
              className="rounded-lg border border-rose-400/30 bg-black/30 px-3 py-1.5 text-xs text-rose-200 hover:bg-rose-500/15 cursor-pointer"
            >
              {customNumber ? `Local Number: ${customNumber}` : '+ Local Helpline'}
            </button>
          </div>

          {showCustomInput && (
            <div className="flex items-center gap-2">
              <input
                type="tel"
                value={customNumber}
                onChange={(e) => {
                  setCustomNumber(e.target.value);
                  saveCustomEmergencyNumber(e.target.value);
                }}
                placeholder="e.g. 102 or local ambulance"
                className="rounded-lg border border-rose-400/40 bg-black/50 px-3 py-1.5 text-xs text-rose-50 font-mono-tabular focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCustomInput(false)}
                className="rounded-lg bg-rose-500/30 px-2.5 py-1.5 text-xs text-rose-100 hover:bg-rose-500/40 cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Symptom Input & Location Search */}
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-emerald-100">{t.describeHowYouFeel}</h3>
            <VoiceMicButton
              compact
              label={t.speakQuestion}
              onTranscript={(spoken) => setSymptoms(spoken)}
              onError={(msg) => setError(msg)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {SYMPTOM_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setSymptoms((prev) => (prev ? `${prev}, ${chip}` : chip))}
                className="rounded-lg border border-emerald-500/25 bg-black/35 px-3 py-1.5 text-xs text-emerald-100 hover:bg-emerald-500/15 cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            placeholder={t.symptomPlaceholder}
            className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
          />

          <div className="space-y-3 pt-2 border-t border-emerald-500/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-emerald-200/85">{t.cityInputLabel}</span>
              <VoiceMicButton
                compact
                label={t.speakToSearch}
                onTranscript={(spoken) => setLocationText(spoken)}
                onError={(msg) => setError(msg)}
              />
            </div>
            <input
              type="text"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="City, town, or street name..."
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
            />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={searching}
                onClick={() => handleFindHospitals(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
              >
                <MapPin className="w-4 h-4" />
                {locating
                  ? 'Checking Location...'
                  : searching
                    ? 'Finding Hospitals...'
                    : t.findNearbyHospitals}
              </button>
              <button
                type="button"
                disabled={searching || !locationText.trim()}
                onClick={() => handleFindHospitals(false)}
                className="rounded-xl border border-emerald-500/30 bg-black/40 px-4 py-2.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 cursor-pointer disabled:opacity-50"
              >
                {t.searchByArea}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
              {error}
            </div>
          )}
        </div>

        {/* Concise Summary to Show Helpers */}
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-emerald-100">
              {t.summaryForDoctor}
            </h3>
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 px-3 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t.copied : t.copySummary}
            </button>
          </div>
          <pre className="rounded-xl border border-emerald-500/15 bg-black/45 p-4 text-xs font-mono-tabular text-emerald-100/90 whitespace-pre-wrap leading-relaxed">
            {responderSummary}
          </pre>
        </div>
      </div>

      {/* Nearby Hospitals & Clinics Results with Side Tap-to-Call Phone Numbers */}
      {(guidance || hospitals.length > 0) && (
        <div className="rounded-xl border border-emerald-500/25 bg-[#07110e]/90 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-emerald-100">
              {t.nearbyHospitalsTitle}
            </h3>
            {guidance && <ReadAloudButton text={guidance} />}
          </div>
          {hospitals.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {hospitals.map((h, i) => (
                <div
                  key={`${h.url}-${i}`}
                  className="rounded-xl border border-emerald-500/25 bg-black/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-emerald-50 truncate">
                      {h.name || 'Hospital / Clinic'}
                    </p>
                    {h.address && (
                      <p className="text-xs text-emerald-200/75 leading-snug">{h.address}</p>
                    )}
                    <a
                      href={h.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200 underline underline-offset-2 pt-0.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      {t.openInMaps}
                    </a>
                  </div>

                  {/* Tap-to-Call Hospital/Clinic Number at Side */}
                  <div className="shrink-0">
                    {h.phone ? (
                      <a
                        href={sanitizeTelHref(h.phone)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-400 transition-colors"
                      >
                        <PhoneCall className="w-4 h-4 shrink-0" />
                        <span>
                          {t.tapToCall}: {h.phone}
                        </span>
                      </a>
                    ) : (
                      <a
                        href={h.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-black/50 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/15"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        View Number in Maps
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {guidance && (
            <div className="rounded-xl border border-emerald-500/15 bg-black/35 p-4 text-sm text-emerald-100/85 leading-relaxed whitespace-pre-line">
              {guidance}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
