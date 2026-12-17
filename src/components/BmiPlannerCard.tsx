import { useEffect, useMemo, useState } from 'react';
import { Scale, Clock, Sparkles, CheckCircle2, AlertTriangle, HeartHandshake, Save } from 'lucide-react';
import type { PatientProfile } from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import { updatePatientProfile } from '../services/firestoreService';
import { ReadAloudButton, VoiceMicButton } from './VoiceMicButton';

interface BmiPlannerCardProps {
  profile: PatientProfile;
  liveHeightCm?: string;
  liveWeightKg?: string;
  onAiProcessingChange?: (processing: boolean) => void;
}

interface BmiPlanScheduleItem {
  timeOfDay: string;
  activity: string;
  duration: string;
}

interface BmiGeneratedPlan {
  statusHeadline: string;
  bmiAssessment: 'underweight' | 'healthy' | 'overweight' | 'needs_care';
  whyItMatters: string;
  dailySchedule: BmiPlanScheduleItem[];
  simpleFoodTips: string[];
  weeklyGoal: string;
  doctorCheckNote: string;
  voiceSummary: string;
  createdAt?: string;
  forBmi?: number;
  dailyMinutes?: string;
  preferences?: string[];
}

const PREFERENCE_OPTIONS = [
  'Gentle Morning Walk',
  'Chair / Knee-Safe Exercises',
  'Yoga & Breathing',
  'Light Home Stretching',
  'Simple Home Meals (Vegetarian)',
  'High-Protein Light Meals',
];

const TIME_OPTIONS = [
  '10 mins / day',
  '15–20 mins / day',
  '30 mins / day',
  '45+ mins / day',
];

function classifyBmi(bmi: number): {
  category: string;
  isHealthy: boolean;
  toneClass: string;
  badgeClass: string;
  plainNote: string;
} {
  if (bmi < 18.5) {
    return {
      category: 'Underweight',
      isHealthy: false,
      toneClass: 'border-amber-500/45 bg-amber-950/25',
      badgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
      plainNote: 'Your weight is a little low for your height. Gentle strength movement and nourishing everyday meals can help.',
    };
  }
  if (bmi < 25) {
    return {
      category: 'Healthy Weight',
      isHealthy: true,
      toneClass: 'border-emerald-500/35 bg-emerald-950/20',
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40',
      plainNote: 'Good news — your BMI is right inside the healthy range (18.5 to 24.9).',
    };
  }
  if (bmi < 30) {
    return {
      category: 'Slightly High (Overweight)',
      isHealthy: false,
      toneClass: 'border-amber-500/45 bg-amber-950/25',
      badgeClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/40',
      plainNote: 'Your BMI is a bit above the usual healthy range. A gentle daily routine made for your pace can help steadily.',
    };
  }
  return {
    category: 'Needs Extra Care (High BMI)',
    isHealthy: false,
    toneClass: 'border-rose-500/45 bg-rose-950/25',
    badgeClass: 'bg-rose-500/20 text-rose-200 border border-rose-400/40',
    plainNote: 'Your BMI is in a range where extra joint-safe movement and simple meal adjustments can really support your heart and knees.',
  };
}

export function BmiPlannerCard({
  profile,
  liveHeightCm,
  liveWeightKg,
  onAiProcessingChange,
}: BmiPlannerCardProps) {
  const { meta, t } = useLanguage();
  const [heightInput, setHeightInput] = useState<string>(
    liveHeightCm ?? (profile.heightCm ? String(profile.heightCm) : ''),
  );
  const [weightInput, setWeightInput] = useState<string>(
    liveWeightKg ?? (profile.weightKg ? String(profile.weightKg) : ''),
  );
  const [savingDims, setSavingDims] = useState(false);
  const [savedDimsNotice, setSavedDimsNotice] = useState<string | null>(null);

  const [selectedPrefs, setSelectedPrefs] = useState<string[]>(['Gentle Morning Walk']);
  const [customPref, setCustomPref] = useState('');
  const [dailyMinutes, setDailyMinutes] = useState('15–20 mins / day');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storageKey = `healthcare_bmi_plan_${profile.uid}`;
  const [plan, setPlan] = useState<BmiGeneratedPlan | null>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as BmiGeneratedPlan) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (liveHeightCm !== undefined) setHeightInput(liveHeightCm);
    else if (profile.heightCm) setHeightInput(String(profile.heightCm));
  }, [liveHeightCm, profile.heightCm]);

  useEffect(() => {
    if (liveWeightKg !== undefined) setWeightInput(liveWeightKg);
    else if (profile.weightKg) setWeightInput(String(profile.weightKg));
  }, [liveWeightKg, profile.weightKg]);

  useEffect(() => {
    const syncPlan = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        setPlan(raw ? (JSON.parse(raw) as BmiGeneratedPlan) : null);
      } catch {
        // Ignore parse error
      }
    };
    window.addEventListener('healthcare-bmi-plan-change', syncPlan);
    return () => window.removeEventListener('healthcare-bmi-plan-change', syncPlan);
  }, [storageKey]);

  const parsedHeight = Number(heightInput);
  const parsedWeight = Number(weightInput);

  const bmiValue = useMemo(() => {
    if (parsedHeight >= 50 && parsedHeight <= 260 && parsedWeight >= 15 && parsedWeight <= 350) {
      return Number((parsedWeight / Math.pow(parsedHeight / 100, 2)).toFixed(1));
    }
    return null;
  }, [parsedHeight, parsedWeight]);

  const status = bmiValue ? classifyBmi(bmiValue) : null;

  const togglePref = (pref: string) => {
    setSelectedPrefs((prev) =>
      prev.includes(pref) ? prev.filter((item) => item !== pref) : [...prev, pref],
    );
  };

  const handleSaveDimensions = async () => {
    if (!bmiValue) {
      setError('Please enter valid height (cm) and weight (kg) first.');
      return;
    }
    setError(null);
    setSavingDims(true);
    try {
      await updatePatientProfile(profile.uid, {
        heightCm: parsedHeight,
        weightKg: parsedWeight,
      });
      setSavedDimsNotice('Height and weight saved.');
      setTimeout(() => setSavedDimsNotice(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save height and weight.');
    } finally {
      setSavingDims(false);
    }
  };

  const handleBuildPlan = async () => {
    if (!bmiValue || !status) {
      setError('Please enter your height (cm) and weight (kg) to check your BMI first.');
      return;
    }
    setError(null);
    setGenerating(true);
    onAiProcessingChange?.(true);
    try {
      // Also persist updated height/weight quietly if changed
      if (
        parsedHeight !== profile.heightCm ||
        parsedWeight !== profile.weightKg
      ) {
        await updatePatientProfile(profile.uid, {
          heightCm: parsedHeight,
          weightKg: parsedWeight,
        });
      }

      const res = await apiRequest<BmiGeneratedPlan>('/api/ai/bmi-plan', {
        body: {
          bmi: bmiValue,
          bmiCategory: status.category,
          heightCm: parsedHeight,
          weightKg: parsedWeight,
          preferenceTypes:
            selectedPrefs.length > 0 ? selectedPrefs : ['Gentle Morning Walk'],
          dailyMinutes,
          customPreference: customPref.trim() || undefined,
          patientContext: {
            age: profile.age,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
            previousSurgeries: profile.previousSurgeries,
            dailyActivities: profile.dailyActivities,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const fullPlan: BmiGeneratedPlan = {
        ...res,
        createdAt: new Date().toLocaleDateString(),
        forBmi: bmiValue,
        dailyMinutes,
        preferences: selectedPrefs,
      };
      localStorage.setItem(storageKey, JSON.stringify(fullPlan));
      setPlan(fullPlan);
      window.dispatchEvent(new CustomEvent('healthcare-bmi-plan-change'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build your BMI plan right now.');
    } finally {
      setGenerating(false);
      onAiProcessingChange?.(false);
    }
  };

  const barPercent = bmiValue
    ? Math.max(4, Math.min(96, ((bmiValue - 14) / (38 - 14)) * 100))
    : 50;

  return (
    <div
      className={`rounded-xl border p-5 space-y-5 ${
        status ? status.toneClass : 'border-emerald-500/25 bg-[#07110e]/85'
      }`}
    >
      {/* Header & BMI Number */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-400" />
            <h3 className="text-lg font-bold text-emerald-50">
              Body Mass Index (BMI) Check & Personal Plan
            </h3>
            {status && (
              <span className={`rounded-lg px-2.5 py-0.5 text-xs font-semibold ${status.badgeClass}`}>
                {status.category}
              </span>
            )}
          </div>
          <p className="text-xs text-emerald-100/80 leading-relaxed">
            {status
              ? status.plainNote
              : 'Enter your height and weight below to check your BMI and get a gentle everyday plan made around your favorite activities and daily time.'}
          </p>
        </div>

        {bmiValue && status && (
          <div className="rounded-xl border border-emerald-500/25 bg-black/45 px-4 py-2.5 text-right shrink-0">
            <p className="text-[11px] text-emerald-300/75">Your BMI Score</p>
            <p className="text-2xl font-bold font-mono-tabular text-emerald-50">{bmiValue}</p>
            <p className="text-[11px] text-emerald-300/70">Healthy range: 18.5 – 24.9</p>
          </div>
        )}
      </div>

      {/* Quick Height & Weight Check Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end rounded-xl border border-emerald-500/15 bg-black/30 p-3.5">
        <label className="sm:col-span-4 space-y-1 text-xs">
          <span className="text-emerald-200/80">Height (cm)</span>
          <input
            type="number"
            min={50}
            max={260}
            value={heightInput}
            onChange={(e) => setHeightInput(e.target.value)}
            placeholder="e.g. 165"
            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50 font-mono-tabular"
          />
        </label>
        <label className="sm:col-span-4 space-y-1 text-xs">
          <span className="text-emerald-200/80">Weight (kg)</span>
          <input
            type="number"
            min={15}
            max={350}
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            placeholder="e.g. 68"
            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50 font-mono-tabular"
          />
        </label>
        <div className="sm:col-span-4 flex items-center gap-2">
          <button
            type="button"
            disabled={savingDims || !bmiValue}
            onClick={handleSaveDimensions}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {savingDims ? 'Saving...' : 'Save Measurements'}
          </button>
          {savedDimsNotice && (
            <span className="text-[11px] text-emerald-300">{savedDimsNotice}</span>
          )}
        </div>
      </div>

      {/* Visual BMI Scale Bar */}
      {bmiValue && (
        <div className="space-y-1.5">
          <div className="relative h-3 rounded-full overflow-hidden flex border border-white/10">
            <div className="w-[19%] bg-amber-500/70" title="Underweight (<18.5)" />
            <div className="w-[27%] bg-emerald-500/80" title="Healthy (18.5 - 24.9)" />
            <div className="w-[21%] bg-amber-400/80" title="Overweight (25 - 29.9)" />
            <div className="w-[33%] bg-rose-500/80" title="Needs Care (30+)" />
            <div
              className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_8px_#fff]"
              style={{ left: `calc(${barPercent}% - 3px)` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-emerald-200/70 font-mono-tabular">
            <span>Low (&lt;18.5)</span>
            <span>Good (18.5–24.9)</span>
            <span>Slightly High (25–29.9)</span>
            <span>Needs Care (30+)</span>
          </div>
        </div>
      )}

      {/* Personal Preference & Daily Time Selector */}
      <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {status && !status.isHealthy ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <HeartHandshake className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <h4 className="text-sm font-semibold text-emerald-50">
              {status && !status.isHealthy
                ? 'Your BMI Needs Gentle Attention — Pick What Suits You'
                : 'Build a Gentle Daily Routine for Your Preference & Time'}
            </h4>
          </div>
        </div>

        {/* Step 1: Preference Type */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-emerald-200/85">
            1. What kind of movement or food plan do you prefer? (Tap one or more)
          </p>
          <div className="flex flex-wrap gap-2">
            {PREFERENCE_OPTIONS.map((opt) => {
              const active = selectedPrefs.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => togglePref(opt)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-emerald-950 font-semibold'
                      : 'border border-emerald-500/25 bg-black/40 text-emerald-100 hover:bg-emerald-500/15'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Time Available */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-emerald-200/85 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            2. How much time can you comfortably spend each day?
          </p>
          <div className="flex flex-wrap gap-2">
            {TIME_OPTIONS.map((timeOpt) => {
              const active = dailyMinutes === timeOpt;
              return (
                <button
                  key={timeOpt}
                  type="button"
                  onClick={() => setDailyMinutes(timeOpt)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-400 text-emerald-950'
                      : 'border border-emerald-500/25 bg-black/40 text-emerald-100 hover:bg-emerald-500/15'
                  }`}
                >
                  {timeOpt}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Custom Preference with Voice Mic */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-emerald-200/80">
              3. Anything else we should keep in mind? (e.g. knee pain, home Indian meals, evening walk)
            </span>
            <VoiceMicButton
              compact
              label={t.speakQuestion}
              onTranscript={(spoken) => setCustomPref(spoken)}
              onError={(msg) => setError(msg)}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={customPref}
              onChange={(e) => setCustomPref(e.target.value)}
              placeholder="Optional: type or tap mic (e.g. sore knees, prefer rice & dal, walk indoors)..."
              className="flex-1 rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50"
            />
            <button
              type="button"
              disabled={generating || !bmiValue}
              onClick={handleBuildPlan}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-55 shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Making Your Plan...' : 'Make My Personal Plan'}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>

      {/* Generated BMI Plan Result */}
      {plan && (
        <div className="rounded-xl border border-emerald-500/30 bg-[#05100c]/95 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-emerald-500/15">
            <div className="space-y-1">
              <p className="text-[11px] text-emerald-300/70">
                Personal Plan for BMI {plan.forBmi ?? bmiValue} · {plan.dailyMinutes || dailyMinutes}
                {plan.createdAt ? ` · Updated ${plan.createdAt}` : ''}
              </p>
              <h4 className="text-base font-bold text-emerald-50">{plan.statusHeadline}</h4>
              <p className="text-xs text-emerald-100/85 leading-relaxed">{plan.whyItMatters}</p>
            </div>
            <ReadAloudButton
              text={`${plan.statusHeadline}. ${plan.voiceSummary} Weekly goal: ${plan.weeklyGoal}`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Daily Time-Fitted Schedule */}
            <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-2.5">
              <h5 className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-400" />
                Your Daily Routine ({plan.dailyMinutes || dailyMinutes})
              </h5>
              <div className="space-y-2">
                {(plan.dailySchedule ?? []).map((step, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-emerald-500/15 bg-black/40 p-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-emerald-100">{step.timeOfDay}</p>
                      <p className="text-emerald-100/85 mt-0.5 leading-relaxed">{step.activity}</p>
                    </div>
                    <span className="rounded-md bg-emerald-500/15 border border-emerald-400/25 px-2 py-0.5 text-[11px] font-mono-tabular text-emerald-200 shrink-0">
                      {step.duration}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Simple Everyday Food Tips & Weekly Goal */}
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-2">
                <h5 className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Easy Everyday Food Tips
                </h5>
                <ul className="space-y-1.5 text-xs text-emerald-100/85">
                  {(plan.simpleFoodTips ?? []).map((tip, i) => (
                    <li key={i} className="flex items-start gap-2 leading-relaxed">
                      <span className="text-emerald-400 font-bold">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-emerald-500/20 bg-emerald-950/25 p-3.5 space-y-1 text-xs">
                <p className="font-semibold text-emerald-200">Gentle Weekly Goal</p>
                <p className="text-emerald-100/85 leading-relaxed">{plan.weeklyGoal}</p>
              </div>
            </div>
          </div>

          {plan.doctorCheckNote && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-100/90 leading-relaxed">
              <strong className="text-amber-300">Safety Note: </strong>
              {plan.doctorCheckNote}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
