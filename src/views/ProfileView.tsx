import { useState, useEffect } from 'react';
import { Save, UserCheck, Shield } from 'lucide-react';
import type { MedicalReport, PatientProfile, PrescriptionRecord } from '../types/health';
import { useLanguage } from '../lib/LanguageContext';
import { updatePatientProfile } from '../services/firestoreService';
import { BmiPlannerCard } from '../components/BmiPlannerCard';

interface ProfileViewProps {
  profile: PatientProfile;
  reports: MedicalReport[];
  prescriptions: PrescriptionRecord[];
  onAiProcessingChange?: (processing: boolean) => void;
}

export function ProfileView({
  profile,
  reports,
  prescriptions,
  onAiProcessingChange,
}: ProfileViewProps) {
  const { t } = useLanguage();
  const [fullName, setFullName] = useState(profile.fullName || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [dob, setDob] = useState(profile.dob || '');
  const [age, setAge] = useState(profile.age ? String(profile.age) : '');
  const [heightCm, setHeightCm] = useState(profile.heightCm ? String(profile.heightCm) : '');
  const [weightKg, setWeightKg] = useState(profile.weightKg ? String(profile.weightKg) : '');
  const [bloodGroup, setBloodGroup] = useState(profile.bloodGroup || '');
  const [allergiesText, setAllergiesText] = useState((profile.allergies ?? []).join(', '));
  const [conditionsText, setConditionsText] = useState((profile.existingConditions ?? []).join(', '));
  const [surgeriesText, setSurgeriesText] = useState((profile.previousSurgeries ?? []).join(', '));
  const [dailyActivities, setDailyActivities] = useState(profile.dailyActivities || '');
  const [emergencyContactName, setEmergencyContactName] = useState(profile.emergencyContactName || '');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(profile.emergencyContactPhone || '');
  const [targetHrMin, setTargetHrMin] = useState(String(profile.targetRestingHrMin ?? 55));
  const [targetHrMax, setTargetHrMax] = useState(String(profile.targetRestingHrMax ?? 95));

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile.fullName || '');
    setPhone(profile.phone || '');
    setDob(profile.dob || '');
    setAge(profile.age ? String(profile.age) : '');
    setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
    setWeightKg(profile.weightKg ? String(profile.weightKg) : '');
    setBloodGroup(profile.bloodGroup || '');
    setAllergiesText((profile.allergies ?? []).join(', '));
    setConditionsText((profile.existingConditions ?? []).join(', '));
    setSurgeriesText((profile.previousSurgeries ?? []).join(', '));
    setDailyActivities(profile.dailyActivities || '');
    setEmergencyContactName(profile.emergencyContactName || '');
    setEmergencyContactPhone(profile.emergencyContactPhone || '');
    setTargetHrMin(String(profile.targetRestingHrMin ?? 55));
    setTargetHrMax(String(profile.targetRestingHrMax ?? 95));
  }, [profile]);

  const splitList = (raw: string) =>
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const bmi =
    Number(heightCm) > 0 && Number(weightKg) > 0
      ? (Number(weightKg) / Math.pow(Number(heightCm) / 100, 2)).toFixed(1)
      : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      await updatePatientProfile(profile.uid, {
        fullName: fullName.trim() || profile.fullName,
        email: profile.email,
        phone: phone.trim(),
        dob: dob.trim(),
        age: age ? Number(age) : undefined,
        heightCm: heightCm ? Number(heightCm) : undefined,
        weightKg: weightKg ? Number(weightKg) : undefined,
        bloodGroup: bloodGroup.trim(),
        allergies: splitList(allergiesText),
        existingConditions: splitList(conditionsText),
        previousSurgeries: splitList(surgeriesText),
        dailyActivities: dailyActivities.trim(),
        emergencyContactName: emergencyContactName.trim(),
        emergencyContactPhone: emergencyContactPhone.trim(),
        targetRestingHrMin: targetHrMin ? Number(targetHrMin) : 55,
        targetRestingHrMax: targetHrMax ? Number(targetHrMax) : 95,
      });
      setSavedNotice('Patient profile updated and synchronized with AI clinical context.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-emerald-300/75">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Unique Patient ID:</span>
            <span className="font-mono-tabular font-semibold text-emerald-200">{profile.patientId}</span>
          </div>
          <h2 className="text-xl font-bold text-emerald-50">{t.profileTitle}</h2>
          <p className="text-sm text-emerald-300/75">
            {t.profileSubtitle}
          </p>
        </div>
        {bmi && (
          <div className="rounded-xl border border-emerald-500/20 bg-black/35 px-4 py-2.5 text-right">
            <p className="text-xs text-emerald-300/70">Body Mass Number (BMI)</p>
            <p className="text-xl font-bold font-mono-tabular text-emerald-200">{bmi}</p>
          </div>
        )}
      </div>

      <BmiPlannerCard
        profile={profile}
        liveHeightCm={heightCm}
        liveWeightKg={weightKg}
        onAiProcessingChange={onAiProcessingChange}
      />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-6 space-y-5">
          <h3 className="text-base font-semibold text-emerald-100">Basic Details & Measurements</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Full Name</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Contact Phone</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 234-5678"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Date of Birth</span>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Age (Years)</span>
              <input
                type="number"
                min={0}
                max={130}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="34"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 font-mono-tabular focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Height (cm)</span>
              <input
                type="number"
                min={30}
                max={280}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="172"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 font-mono-tabular focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Weight (kg)</span>
              <input
                type="number"
                min={1}
                max={400}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder="68"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 font-mono-tabular focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Blood Group</span>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              >
                <option value="">Select blood group</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5 text-xs">
                <span className="text-emerald-200/80">Target Rest HR Min</span>
                <input
                  type="number"
                  min={30}
                  max={140}
                  value={targetHrMin}
                  onChange={(e) => setTargetHrMin(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 font-mono-tabular focus:outline-none focus:border-emerald-400"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="text-emerald-200/80">Target Rest HR Max</span>
                <input
                  type="number"
                  min={40}
                  max={180}
                  value={targetHrMax}
                  onChange={(e) => setTargetHrMax(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 font-mono-tabular focus:outline-none focus:border-emerald-400"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-emerald-500/15">
            <h3 className="text-sm font-semibold text-emerald-100">Medical History & Lifestyle</h3>
            <label className="block space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Allergies (comma-separated)</span>
              <input
                type="text"
                value={allergiesText}
                onChange={(e) => setAllergiesText(e.target.value)}
                placeholder="Peanuts, Penicillin, Shellfish"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Existing Medical Conditions (comma-separated)</span>
              <input
                type="text"
                value={conditionsText}
                onChange={(e) => setConditionsText(e.target.value)}
                placeholder="Iron deficiency anemia, Mild asthma"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Previous Surgeries (comma-separated)</span>
              <input
                type="text"
                value={surgeriesText}
                onChange={(e) => setSurgeriesText(e.target.value)}
                placeholder="Appendectomy (2018)"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <label className="block space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Daily Physical Activities</span>
              <textarea
                rows={2}
                value={dailyActivities}
                onChange={(e) => setDailyActivities(e.target.value)}
                placeholder="30 min morning walk, cycling 3x/week, desk work"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
              />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="text-emerald-200/80">Emergency Contact Name</span>
                <input
                  type="text"
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
                />
              </label>
              <label className="space-y-1.5 text-xs">
                <span className="text-emerald-200/80">Emergency Contact Phone</span>
                <input
                  type="tel"
                  value={emergencyContactPhone}
                  onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
          {savedNotice && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
              {savedNotice}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : t.saveChanges}
            </button>
          </div>
        </div>

        {/* Right Side Clinical Snapshot */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              Patient Record Summary
            </h3>
            <div className="space-y-2 text-xs text-emerald-200/80">
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span className="text-emerald-300/65">Email</span>
                <span className="font-mono-tabular truncate max-w-[180px]">{profile.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span className="text-emerald-300/65">Reports on File</span>
                <span className="font-mono-tabular font-semibold">{reports.length}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span className="text-emerald-300/65">Existing Prescriptions</span>
                <span className="font-mono-tabular font-semibold">{prescriptions.length}</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-emerald-100">Existing Prescriptions</h3>
            {prescriptions.length === 0 ? (
              <p className="text-xs text-emerald-300/60">
                No prescriptions stored yet. Upload a prescription in Medical Reports or add one in Medicines.
              </p>
            ) : (
              <div className="space-y-2.5">
                {prescriptions.slice(0, 6).map((rx) => (
                  <div
                    key={rx.id}
                    className="rounded-lg border border-emerald-500/15 bg-black/30 p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-50">{rx.medicineName}</span>
                      <span className="text-[11px] text-emerald-300/75 capitalize">
                        {rx.prescriptionStatus}
                      </span>
                    </div>
                    <p className="text-emerald-200/70">
                      {rx.dosage} · {rx.frequency}
                    </p>
                    {rx.prescribedDate && (
                      <p className="text-[11px] text-emerald-300/55">
                        Prescribed {rx.prescribedDate} {rx.prescribedBy ? `by ${rx.prescribedBy}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
