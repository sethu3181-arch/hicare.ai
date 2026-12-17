import { useState } from 'react';
import { BellRing, Pill, Plus, Trash2, Check, X, FileCheck2 } from 'lucide-react';
import type {
  MedicationLog,
  MedicineSchedule,
  PatientProfile,
  PrescriptionRecord,
  PrescriptionStatus,
} from '../types/health';
import {
  deleteMedicineSchedule,
  logMedicationEvent,
  saveMedicineSchedule,
  savePrescription,
  toggleMedicineReminder,
  updatePrescriptionStatus,
} from '../services/firestoreService';
import { useLanguage } from '../lib/LanguageContext';

interface MedicinesViewProps {
  profile: PatientProfile;
  medicines: MedicineSchedule[];
  prescriptions: PrescriptionRecord[];
  medicationLogs: MedicationLog[];
  onTriggerTestReminder: (med: MedicineSchedule) => void;
}

export function MedicinesView({
  profile,
  medicines,
  prescriptions,
  medicationLogs,
  onTriggerTestReminder,
}: MedicinesViewProps) {
  const { t } = useLanguage();
  const [medicineName, setMedicineName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('Once daily');
  const [scheduledTime, setScheduledTime] = useState('08:00');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');
  const [instructions, setInstructions] = useState('');
  const [rxStatus, setRxStatus] = useState<PrescriptionStatus>('active');
  const [saving, setSaving] = useState(false);

  // Add standalone previous/doctor prescription form
  const [rxMed, setRxMed] = useState('');
  const [rxDosage, setRxDosage] = useState('');
  const [rxFreq, setRxFreq] = useState('');
  const [rxDoctor, setRxDoctor] = useState('');
  const [rxDate, setRxDate] = useState('');
  const [rxFor, setRxFor] = useState('');
  const [rxPrevStatus, setRxPrevStatus] = useState<PrescriptionStatus>('previous');

  const handleAddMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medicineName.trim() || !dosage.trim()) return;
    setSaving(true);
    try {
      await saveMedicineSchedule(profile.uid, {
        medicineName: medicineName.trim(),
        dosage: dosage.trim(),
        frequency: frequency.trim(),
        scheduledTime,
        startDate,
        endDate: endDate || undefined,
        instructions: instructions.trim() || undefined,
        prescriptionStatus: rxStatus,
        reminderEnabled: true,
      });
      setMedicineName('');
      setDosage('');
      setInstructions('');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rxMed.trim() || !rxDosage.trim()) return;
    await savePrescription(profile.uid, {
      medicineName: rxMed.trim(),
      dosage: rxDosage.trim(),
      frequency: rxFreq.trim() || 'As directed',
      prescribedBy: rxDoctor.trim() || undefined,
      prescribedDate: rxDate || undefined,
      prescribedFor: rxFor.trim() || undefined,
      prescriptionStatus: rxPrevStatus,
    });
    setRxMed('');
    setRxDosage('');
    setRxFreq('');
    setRxDoctor('');
    setRxFor('');
  };

  const handleManualLog = async (med: MedicineSchedule, status: 'consumed' | 'not_consumed') => {
    await logMedicationEvent(profile.uid, {
      medicineId: med.id,
      medicineName: med.medicineName,
      scheduledFor: `${new Date().toISOString().slice(0, 10)} ${med.scheduledTime}`,
      status,
      notes: 'Logged manually from Medicines dashboard',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div>
          <h2 className="text-xl font-bold text-emerald-50">{t.medicinesTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">
            {t.medicinesSubtitle}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Add Medicine Schedule */}
        <form
          onSubmit={handleAddMedicine}
          className="lg:col-span-5 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-400" />
            Schedule Medicine Reminder
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-emerald-200/80">Medicine Name</span>
              <input
                type="text"
                required
                value={medicineName}
                onChange={(e) => setMedicineName(e.target.value)}
                placeholder="e.g., Ferrous Sulfate"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Dosage</span>
              <input
                type="text"
                required
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 325 mg"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Scheduled Time</span>
              <input
                type="time"
                required
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Frequency</span>
              <input
                type="text"
                required
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Prescription Status</span>
              <select
                value={rxStatus}
                onChange={(e) => setRxStatus(e.target.value as PrescriptionStatus)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-emerald-50"
              >
                <option value="active">Active</option>
                <option value="previous">Previous</option>
                <option value="discontinued">Discontinued</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Start Date</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">End Date (Optional)</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-emerald-200/80">Doctor&apos;s Instructions</span>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Take after breakfast with vitamin C; avoid tea/coffee within 1 hour"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            {saving ? 'Saving Schedule...' : 'Add Medicine Schedule'}
          </button>
        </form>

        {/* Active Medicine Schedules */}
        <div className="lg:col-span-7 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <Pill className="w-4 h-4 text-emerald-400" />
            Scheduled Medicines ({medicines.length})
          </h3>
          {medicines.length === 0 ? (
            <p className="text-xs text-emerald-300/60">
              No medicines scheduled yet. Add your active prescriptions to enable audible dose reminders.
            </p>
          ) : (
            <div className="space-y-3">
              {medicines.map((med) => (
                <div
                  key={med.id}
                  className="rounded-xl border border-emerald-500/15 bg-black/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-emerald-50">{med.medicineName}</span>
                      <span className="text-[11px] font-mono-tabular text-emerald-300/80">
                        {med.dosage} · {med.scheduledTime}
                      </span>
                      <span className="text-[11px] capitalize text-emerald-300/65">
                        · {med.prescriptionStatus}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-200/75">
                      {med.frequency}
                      {med.instructions ? ` · ${med.instructions}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onTriggerTestReminder(med)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      Trigger Reminder
                    </button>
                    <button
                      type="button"
                      onClick={() => handleManualLog(med, 'consumed')}
                      title="Mark Consumed"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Consumed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleManualLog(med, 'not_consumed')}
                      title="Mark Not Consumed"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 px-2.5 py-1.5 text-[11px] text-amber-200 hover:bg-amber-500/15 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Skipped
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMedicineReminder(profile.uid, med.id, !med.reminderEnabled)}
                      className="rounded-lg border border-emerald-500/20 px-2.5 py-1.5 text-[11px] text-emerald-300/80 hover:bg-black/50 cursor-pointer"
                    >
                      {med.reminderEnabled ? 'Alarm On' : 'Alarm Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMedicineSchedule(profile.uid, med.id)}
                      className="p-1.5 rounded-lg text-rose-300/80 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Previous Doctor Prescriptions Vault & Medication History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
          <h3 className="text-base font-semibold text-emerald-100 flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-emerald-400" />
            Doctor Prescriptions Saved
          </h3>
          <form onSubmit={handleAddPrescription} className="grid grid-cols-2 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={rxMed}
              onChange={(e) => setRxMed(e.target.value)}
              placeholder="Medicine (e.g., Iron + Folic Acid)"
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              required
              value={rxDosage}
              onChange={(e) => setRxDosage(e.target.value)}
              placeholder="Dosage (e.g., 100 mg)"
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              value={rxFreq}
              onChange={(e) => setRxFreq(e.target.value)}
              placeholder="Frequency (e.g., Once daily)"
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              value={rxDoctor}
              onChange={(e) => setRxDoctor(e.target.value)}
              placeholder="Prescribing Doctor"
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              value={rxFor}
              onChange={(e) => setRxFor(e.target.value)}
              placeholder="Medical Purpose (e.g., Low Haemoglobin)"
              className="rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={rxDate}
                onChange={(e) => setRxDate(e.target.value)}
                className="flex-1 rounded-lg border border-emerald-500/25 bg-black/40 px-2 py-2 text-emerald-50"
              />
              <select
                value={rxPrevStatus}
                onChange={(e) => setRxPrevStatus(e.target.value as PrescriptionStatus)}
                className="rounded-lg border border-emerald-500/25 bg-black/60 px-2 py-2 text-emerald-50"
              >
                <option value="previous">Previous</option>
                <option value="active">Active</option>
                <option value="discontinued">Discontinued</option>
                <option value="unknown">Unknown</option>
              </select>
            </div>
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-emerald-500/20 border border-emerald-400/30 py-2 font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
            >
              Add Prescription Record
            </button>
          </form>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {prescriptions.map((rx) => (
              <div
                key={rx.id}
                className="rounded-lg border border-emerald-500/15 bg-black/30 p-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-emerald-50">
                    {rx.medicineName} · {rx.dosage}
                  </p>
                  <p className="text-emerald-300/70">
                    {rx.frequency} {rx.prescribedFor ? `· For ${rx.prescribedFor}` : ''}
                    {rx.prescribedDate ? ` · ${rx.prescribedDate}` : ''}
                  </p>
                </div>
                <select
                  value={rx.prescriptionStatus}
                  onChange={(e) =>
                    updatePrescriptionStatus(
                      profile.uid,
                      rx.id,
                      e.target.value as PrescriptionStatus,
                    )
                  }
                  className="rounded-md border border-emerald-500/25 bg-black/60 px-2 py-1 text-[11px] text-emerald-200"
                >
                  <option value="active">Active</option>
                  <option value="previous">Previous</option>
                  <option value="discontinued">Discontinued</option>
                  <option value="unknown">Unknown</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Medication Adherence History */}
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-base font-semibold text-emerald-100">Medicines Taken & Missed Log</h3>
          {medicationLogs.length === 0 ? (
            <p className="text-xs text-emerald-300/60">
              No intake confirmations or missed reminders logged yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {medicationLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-emerald-500/15 bg-black/30 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-emerald-50">{log.medicineName}</p>
                    <p className="text-[11px] text-emerald-300/65 font-mono-tabular">
                      Scheduled: {log.scheduledFor}
                    </p>
                  </div>
                  <span
                    className={`font-semibold capitalize ${
                      log.status === 'consumed'
                        ? 'text-emerald-400'
                        : log.status === 'missed'
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {log.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
