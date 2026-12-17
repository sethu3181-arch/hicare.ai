import { useMemo, useState } from 'react';
import { History, ArrowLeftRight } from 'lucide-react';
import type {
  AppointmentRecord,
  HealthMeasurement,
  MedicalReport,
  MedicationLog,
  NotificationItem,
  NutritionPlan,
  PrescriptionRecord,
} from '../types/health';
import { TrendChart } from '../components/TrendChart';
import { useLanguage } from '../lib/LanguageContext';

interface HistoryViewProps {
  reports: MedicalReport[];
  measurements: HealthMeasurement[];
  prescriptions: PrescriptionRecord[];
  medicationLogs: MedicationLog[];
  appointments: AppointmentRecord[];
  nutritionPlans: NutritionPlan[];
  notifications: NotificationItem[];
}

export function HistoryView({
  reports,
  measurements,
  prescriptions,
  medicationLogs,
  appointments,
  nutritionPlans,
  notifications,
}: HistoryViewProps) {
  const { t } = useLanguage();
  const [reportAId, setReportAId] = useState(reports[0]?.id ?? '');
  const [reportBId, setReportBId] = useState(reports[1]?.id ?? '');

  const reportA = reports.find((r) => r.id === reportAId) ?? reports[0];
  const reportB = reports.find((r) => r.id === reportBId) ?? reports[1];

  const hrHistory = useMemo(
    () =>
      measurements
        .filter((m) => m.metricType === 'heart_rate' || m.metricType === 'resting_heart_rate')
        .slice(0, 30)
        .reverse()
        .map((m) => ({
          label: m.recordedAt.slice(0, 10),
          value: m.value,
          unit: m.unit,
          source: m.source,
          status: m.rangeStatus,
        })),
    [measurements],
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <h2 className="text-xl font-bold text-emerald-50 flex items-center gap-2">
          <History className="w-5 h-5 text-emerald-400" />
          {t.historyTitle}
        </h2>
        <p className="text-sm text-emerald-300/75 mt-1">
          {t.historySubtitle}
        </p>
      </div>

      {/* Multi-date Report Comparison */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-emerald-400" />
            Compare Medical Reports Across Dates
          </h3>
          {reports.length >= 2 && (
            <div className="flex flex-wrap gap-2 text-xs">
              <select
                value={reportA?.id ?? ''}
                onChange={(e) => setReportAId(e.target.value)}
                className="rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-1.5 text-emerald-50"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reportDate} · {r.title}
                  </option>
                ))}
              </select>
              <select
                value={reportB?.id ?? ''}
                onChange={(e) => setReportBId(e.target.value)}
                className="rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-1.5 text-emerald-50"
              >
                {reports.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reportDate} · {r.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {reports.length < 2 ? (
          <p className="text-xs text-emerald-300/60">
            Upload at least two medical reports to compare biomarkers side-by-side across dates.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[reportA, reportB].map(
              (rep, idx) =>
                rep && (
                  <div
                    key={idx}
                    className="rounded-xl border border-emerald-500/15 bg-black/35 p-4 space-y-2 text-xs"
                  >
                    <p className="font-semibold text-emerald-50">
                      {rep.title} ({rep.reportDate})
                    </p>
                    <p className="text-emerald-300/70">{rep.category}</p>
                    <div className="space-y-1 pt-1">
                      {(rep.keyValues ?? []).slice(0, 6).map((kv, i) => (
                        <div key={i} className="flex justify-between font-mono-tabular">
                          <span className="text-emerald-200/80">{kv.name}</span>
                          <span className="text-emerald-100">
                            {kv.value} {kv.unit} ({kv.status})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ),
            )}
          </div>
        )}
      </div>

      <TrendChart
        title={t.heartTrendTitle}
        subtitle={t.heartTrendSubtitle}
        points={hrHistory}
      />

      {/* Unified Chronological Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-100">Prescriptions ({prescriptions.length})</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {prescriptions.map((p) => (
              <div key={p.id} className="border-b border-emerald-500/10 pb-2">
                <p className="font-medium text-emerald-50">{p.medicineName} · {p.dosage}</p>
                <p className="text-emerald-300/65">{p.prescriptionStatus} · {p.prescribedDate || 'Date N/A'}</p>
              </div>
            ))}
            {prescriptions.length === 0 && <p className="text-emerald-300/60">No prescriptions recorded.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-100">Medication History ({medicationLogs.length})</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {medicationLogs.map((l) => (
              <div key={l.id} className="border-b border-emerald-500/10 pb-2">
                <p className="font-medium text-emerald-50">{l.medicineName}</p>
                <p className="text-emerald-300/65">{l.status.replace('_', ' ')} · {l.scheduledFor}</p>
              </div>
            ))}
            {medicationLogs.length === 0 && <p className="text-emerald-300/60">No medication logs yet.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-100">Alerts & Nutrition ({notifications.length + nutritionPlans.length})</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {notifications.slice(0, 8).map((n) => (
              <div key={n.id} className="border-b border-emerald-500/10 pb-2">
                <p className="font-medium text-emerald-50">{n.title}</p>
                <p className="text-emerald-300/65 truncate">{n.message}</p>
              </div>
            ))}
            {appointments.slice(0, 4).map((a) => (
              <div key={a.id} className="border-b border-emerald-500/10 pb-2">
                <p className="font-medium text-emerald-50">Visit: {a.doctorName}</p>
                <p className="text-emerald-300/65">{a.appointmentDate} · {a.status}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
