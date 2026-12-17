import { useMemo } from 'react';
import {
  Heart,
  Droplets,
  Footprints,
  Moon,
  CalendarClock,
  Pill,
  FileText,
  Receipt,
  AlertTriangle,
  Bot,
  ArrowUpRight,
  Watch,
} from 'lucide-react';
import type {
  AiCoreState,
  AppointmentRecord,
  BillRecord,
  HealthMeasurement,
  MedicalReport,
  MedicineSchedule,
  NavSection,
  NotificationItem,
  PatientProfile,
  SmartwatchConnection,
} from '../types/health';
import { useLanguage } from '../lib/LanguageContext';
import { getBillRemaining } from '../services/firestoreService';
import { CentralAiCore3D } from '../components/CentralAiCore3D';
import { TrendChart } from '../components/TrendChart';

interface DashboardViewProps {
  profile: PatientProfile;
  connections: SmartwatchConnection[];
  measurements: HealthMeasurement[];
  reports: MedicalReport[];
  medicines: MedicineSchedule[];
  appointments: AppointmentRecord[];
  bills: BillRecord[];
  notifications: NotificationItem[];
  aiState: AiCoreState;
  latestAiInsight: string;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  profile,
  connections,
  measurements,
  reports,
  medicines,
  appointments,
  bills,
  notifications,
  aiState,
  latestAiInsight,
  onNavigate,
}: DashboardViewProps) {
  const { t } = useLanguage();

  const latestByMetric = useMemo(() => {
    const map = new Map<string, HealthMeasurement>();
    for (const m of measurements) {
      if (!map.has(m.metricType)) {
        map.set(m.metricType, m);
      }
    }
    return map;
  }, [measurements]);

  const hr = latestByMetric.get('heart_rate') ?? latestByMetric.get('resting_heart_rate');
  const spo2 = latestByMetric.get('spo2');
  const steps = latestByMetric.get('steps');
  const sleep = latestByMetric.get('sleep_duration');

  const upcomingAppts = appointments.filter((a) => a.status === 'upcoming');
  const activeMeds = medicines.filter((m) => m.prescriptionStatus === 'active');
  const pendingBills = bills.filter((b) => getBillRemaining(b) > 0);
  const pendingBillsTotal = pendingBills.reduce((sum, b) => sum + getBillRemaining(b), 0);
  const recentAlerts = notifications.filter((n) => n.severity !== 'info' || !n.read).slice(0, 4);
  const connectedWatch = connections.find((c) => c.status === 'connected');

  const hrTrend = useMemo(() => {
    return measurements
      .filter((m) => m.metricType === 'heart_rate' || m.metricType === 'resting_heart_rate')
      .slice(0, 14)
      .reverse()
      .map((m) => ({
        label: m.recordedAt.slice(5, 16).replace('T', ' '),
        value: m.value,
        unit: m.unit,
        source: m.source,
        status: m.rangeStatus,
      }));
  }, [measurements]);

  const spo2Trend = useMemo(() => {
    return measurements
      .filter((m) => m.metricType === 'spo2')
      .slice(0, 14)
      .reverse()
      .map((m) => ({
        label: m.recordedAt.slice(5, 16).replace('T', ' '),
        value: m.value,
        unit: m.unit,
        source: m.source,
        status: m.rangeStatus,
      }));
  }, [measurements]);

  const statusTone = (status?: string) => {
    if (status === 'requires_attention') return 'text-rose-400';
    if (status === 'outside_expected') return 'text-amber-400';
    return 'text-emerald-400';
  };

  const statusText = (status?: string) => {
    if (status === 'requires_attention') return t.statusCheckDoctor;
    if (status === 'outside_expected') return t.statusOutside;
    if (status === 'within_expected') return t.statusNormal;
    return t.statusNoReading;
  };

  const computedAiState: AiCoreState =
    aiState !== 'idle'
      ? aiState
      : recentAlerts.some((a) => a.severity === 'urgent')
        ? 'alert'
        : 'idle';

  return (
    <div className="space-y-6">
      {/* Top Command Row: Left Vitals · Center 3D AI Core · Right Daily Care */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Left Column: Simple Everyday Health Numbers */}
        <div className="xl:col-span-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('smartwatch')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-emerald-300/85">{t.heartBeatTitle}</span>
              <Heart className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono-tabular text-emerald-50">
                {hr ? hr.value : '--'}
              </span>
              <span className="text-xs font-mono-tabular text-emerald-300/65">{hr?.unit ?? 'BPM'}</span>
            </div>
            <p className={`mt-1.5 text-xs font-medium ${statusTone(hr?.rangeStatus)}`}>
              {statusText(hr?.rangeStatus)}
            </p>
            <p className="mt-1 text-xs text-emerald-300/60 truncate">
              {hr ? `${hr.source} · ${hr.recordedAt}` : t.noActiveWatch}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('smartwatch')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-emerald-300/85">{t.oxygenLevelTitle}</span>
              <Droplets className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-bold font-mono-tabular text-emerald-50">
                {spo2 ? spo2.value : '--'}
              </span>
              <span className="text-xs font-mono-tabular text-emerald-300/65">{spo2?.unit ?? '%'}</span>
            </div>
            <p className={`mt-1.5 text-xs font-medium ${statusTone(spo2?.rangeStatus)}`}>
              {statusText(spo2?.rangeStatus)}
            </p>
            <p className="mt-1 text-xs text-emerald-300/60 truncate">
              {spo2 ? `${spo2.source} · ${spo2.recordedAt}` : t.statusNoReading}
            </p>
          </button>

          <div className="grid grid-cols-2 gap-4 sm:col-span-2 xl:col-span-1">
            <button
              type="button"
              onClick={() => onNavigate('smartwatch')}
              className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-300/85">{t.dailyStepsTitle}</span>
                <Footprints className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
                {steps ? steps.value.toLocaleString() : '--'}
              </p>
              <p className="mt-1 text-[11px] text-emerald-300/60 truncate">
                {steps ? `${steps.source} · ${steps.recordedAt.slice(0, 10)}` : t.statusNoReading}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('smartwatch')}
              className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-300/85">{t.sleepHoursTitle}</span>
                <Moon className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
                {sleep ? `${sleep.value}h` : '--'}
              </p>
              <p className="mt-1 text-[11px] text-emerald-300/60 truncate">
                {sleep ? `${sleep.source} · ${sleep.recordedAt.slice(0, 10)}` : t.statusNoReading}
              </p>
            </button>
          </div>
        </div>

        {/* Center Focal Anchor: Genuine 3D AI Core */}
        <div className="xl:col-span-4 rounded-2xl border border-emerald-500/25 bg-[#050d0a]/90 p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-emerald-300">
              {t.patientIdLabel}: {profile.patientId}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('smartwatch')}
              className="inline-flex items-center gap-1.5 text-emerald-300/80 hover:text-emerald-100 cursor-pointer"
            >
              <Watch className="w-3.5 h-3.5" />
              {connectedWatch ? connectedWatch.deviceName : t.noActiveWatch}
            </button>
          </div>

          <CentralAiCore3D
            aiState={computedAiState}
            statusLabel={
              computedAiState === 'alert'
                ? t.coreAlertLabel
                : connectedWatch
                  ? `${connectedWatch.deviceName}`
                  : t.coreActiveLabel
            }
          />

          <div className="pt-3 border-t border-emerald-500/15 flex items-center justify-between gap-3">
            <p className="text-xs text-emerald-200/80 line-clamp-2">
              {latestAiInsight}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 text-xs font-medium text-emerald-100 hover:bg-emerald-500/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.askHelperButton} <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Column: Visits, Medicines, Reports, Bills & Notices */}
        <div className="xl:col-span-4 grid grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300/85">{t.upcomingVisitsTitle}</span>
              <CalendarClock className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
              {upcomingAppts.length}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300/65 truncate">
              {upcomingAppts[0]
                ? `${upcomingAppts[0].appointmentDate} · ${upcomingAppts[0].doctorName}`
                : '—'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('medicines')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300/85">{t.activeMedicinesTitle}</span>
              <Pill className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
              {activeMeds.length}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300/65 truncate">
              {activeMeds[0]
                ? `${activeMeds[0].medicineName} (${activeMeds[0].scheduledTime})`
                : '—'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300/85">{t.myReportsTitle}</span>
              <FileText className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
              {reports.length}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300/65 truncate">
              {reports[0] ? reports[0].title : t.uploadReportButton}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('bills')}
            className="text-left rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 hover:border-emerald-400/45 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-300/85">{t.billsToPayTitle}</span>
              <Receipt className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono-tabular text-emerald-50">
              {pendingBills.length}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300/65 truncate font-mono-tabular">
              {pendingBills.length > 0 ? `$${pendingBillsTotal.toFixed(2)}` : '$0.00'}
            </p>
          </button>

          {/* Recent Notices Card */}
          <div className="col-span-2 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-emerald-100 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                {t.recentAlertsTitle}
              </span>
              <span className="text-xs font-mono-tabular text-emerald-300/65">
                {recentAlerts.length}
              </span>
            </div>
            {recentAlerts.length === 0 ? (
              <p className="text-xs text-emerald-300/70">
                {t.noAlertsMsg}
              </p>
            ) : (
              <div className="space-y-2">
                {recentAlerts.slice(0, 2).map((alert) => (
                  <button
                    key={alert.id}
                    type="button"
                    onClick={() => onNavigate((alert.actionRoute as NavSection) || 'dashboard')}
                    className="w-full text-left rounded-lg border border-emerald-500/15 bg-black/30 px-3 py-2 hover:border-emerald-400/35 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-medium text-emerald-50 truncate">{alert.title}</p>
                    <p className="text-[11px] text-emerald-300/65 truncate">{alert.message}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Simple Trend Graphs + Health Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4">
          <TrendChart
            title={t.heartTrendTitle}
            subtitle={t.heartTrendSubtitle}
            points={hrTrend}
            referenceBand={{
              min: profile.targetRestingHrMin ?? 55,
              max: profile.targetRestingHrMax ?? 95,
              label: `${profile.targetRestingHrMin ?? 55}–${profile.targetRestingHrMax ?? 95} BPM`,
            }}
          />
        </div>
        <div className="lg:col-span-4">
          <TrendChart
            title={t.oxygenTrendTitle}
            subtitle={t.oxygenTrendSubtitle}
            points={spo2Trend}
            accentColor="#2dd4bf"
            referenceBand={{ min: 95, max: 100, label: '95–100%' }}
          />
        </div>
        <div className="lg:col-span-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-base font-semibold text-emerald-50 flex items-center gap-2">
                <Bot className="w-4 h-4 text-emerald-400" />
                {t.healthTipsTitle}
              </h3>
            </div>
            <p className="text-sm text-emerald-100/85 leading-relaxed">
              {latestAiInsight}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-emerald-500/15">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-3 py-2 rounded-lg border border-emerald-500/25 bg-black/30 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              {t.uploadReportButton}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('nutrition')}
              className="px-3 py-2 rounded-lg border border-emerald-500/25 bg-black/30 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 transition-colors cursor-pointer"
            >
              {t.foodGuideButton}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('agent')}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              {t.openHelperButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
