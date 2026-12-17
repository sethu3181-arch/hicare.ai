import { useState } from 'react';
import { Apple, RefreshCw, AlertCircle, Pill } from 'lucide-react';
import type {
  MedicalReport,
  NutritionPlan,
  PatientProfile,
  PrescriptionRecord,
} from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import { ReadAloudButton } from '../components/VoiceMicButton';
import { BmiPlannerCard } from '../components/BmiPlannerCard';
import { clearNutritionPlans, saveNutritionPlan } from '../services/firestoreService';

interface NutritionViewProps {
  profile: PatientProfile;
  reports: MedicalReport[];
  prescriptions: PrescriptionRecord[];
  nutritionPlans: NutritionPlan[];
  onAiProcessingChange: (processing: boolean) => void;
}

export function NutritionView({
  profile,
  reports,
  prescriptions,
  nutritionPlans,
  onAiProcessingChange,
}: NutritionViewProps) {
  const { t, meta } = useLanguage();
  const [refreshing, setRefreshing] = useState(false);
  const [weeklySummary, setWeeklySummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRefreshNutrition = async () => {
    setRefreshing(true);
    setError(null);
    onAiProcessingChange(true);
    try {
      const res = await apiRequest<{
        weeklyGuidanceSummary: string;
        plans: Array<{
          nutrientName: string;
          latestValue?: string;
          referenceRange?: string;
          previousValue?: string;
          status: 'normal' | 'low' | 'high' | 'insufficient_data';
          recommendedFoods: string[];
          aiExplanation: string;
          followUpSuggestion?: string;
          previousPrescriptionNote?: string;
        }>;
      }>('/api/ai/nutrition-refresh', {
        body: {
          patientContext: {
            age: profile.age,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
            dailyActivities: profile.dailyActivities,
          },
          reports: reports.slice(0, 10).map((r) => ({
            title: r.title,
            category: r.category,
            reportDate: r.reportDate,
            keyValues: r.keyValues,
            extractedSummary: r.extractedSummary,
          })),
          prescriptions: prescriptions.slice(0, 15).map((p) => ({
            medicineName: p.medicineName,
            dosage: p.dosage,
            frequency: p.frequency,
            prescribedDate: p.prescribedDate,
            prescribedBy: p.prescribedBy,
            prescriptionStatus: p.prescriptionStatus,
            prescribedFor: p.prescribedFor,
          })),
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      await clearNutritionPlans(profile.uid);
      for (const plan of res.plans ?? []) {
        await saveNutritionPlan(profile.uid, plan);
      }
      setWeeklySummary(res.weeklyGuidanceSummary || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate nutrition recommendations.');
    } finally {
      setRefreshing(false);
      onAiProcessingChange(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div>
          <h2 className="text-xl font-bold text-emerald-50">{t.nutritionTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">
            {t.nutritionSubtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshNutrition}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Checking Your Reports...' : t.nutritionGenerateBtn}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <BmiPlannerCard
        profile={profile}
        onAiProcessingChange={onAiProcessingChange}
      />

      {weeklySummary && (
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 p-5 space-y-1.5">
          <h3 className="text-sm font-semibold text-emerald-100">Weekly Nutrition Summary</h3>
          <p className="text-xs text-emerald-100/85 leading-relaxed">{weeklySummary}</p>
        </div>
      )}

      {nutritionPlans.length === 0 ? (
        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-10 text-center space-y-3">
          <Apple className="w-8 h-8 text-emerald-400/70 mx-auto" />
          <h3 className="text-sm font-semibold text-emerald-100">
            No Nutrient Analysis Stored Yet
          </h3>
          <p className="text-xs text-emerald-300/65 max-w-md mx-auto">
            Upload a blood test (Haemoglobin, Iron/Ferritin, Vitamin B12, Vitamin D, Calcium, or Sugar test) in Medical Reports or click Generate Personalized Nutrition Plan above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {nutritionPlans.map((plan) => {
            const tone =
              plan.status === 'low' || plan.status === 'high'
                ? 'text-amber-300'
                : plan.status === 'normal'
                  ? 'text-emerald-300'
                  : 'text-emerald-300/60';
            return (
              <div
                key={plan.id}
                className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-emerald-500/15">
                  <div>
                    <h3 className="text-base font-bold text-emerald-50">{plan.nutrientName}</h3>
                    <p className="text-xs text-emerald-300/70 mt-0.5 font-mono-tabular">
                      Latest: {plan.latestValue || 'Not reported'} · Ref: {plan.referenceRange || 'Lab dependent'}
                      {plan.previousValue ? ` · Prev: ${plan.previousValue}` : ''}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold capitalize ${tone}`}>
                    {plan.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-emerald-100/85 leading-relaxed">{plan.aiExplanation}</p>
                  <ReadAloudButton text={plan.aiExplanation} />
                </div>

                {plan.recommendedFoods.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="text-xs font-semibold text-emerald-200">Good Foods to Eat</h4>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-emerald-100/85">
                      {plan.recommendedFoods.map((food, i) => (
                        <li
                          key={i}
                          className="rounded-lg border border-emerald-500/15 bg-black/30 px-2.5 py-1.5"
                        >
                          {food}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {plan.previousPrescriptionNote && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 p-3 text-xs text-amber-100/90 space-y-1">
                    <p className="font-semibold flex items-center gap-1.5 text-amber-300">
                      <Pill className="w-3.5 h-3.5" />
                      Your Doctor Gave This Medicine Before
                    </p>
                    <p className="leading-relaxed">{plan.previousPrescriptionNote}</p>
                  </div>
                )}

                {plan.followUpSuggestion && (
                  <p className="text-[11px] text-emerald-300/75 flex items-start gap-1.5 pt-1">
                    <AlertCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{plan.followUpSuggestion}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
