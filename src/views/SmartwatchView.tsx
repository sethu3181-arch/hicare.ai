import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Upload,
  RefreshCw,
  Watch,
  AlertTriangle,
  CheckCircle2,
  Plus,
  PlugZap,
  Unplug,
} from 'lucide-react';
import type {
  HealthMeasurement,
  MetricType,
  PatientProfile,
  SmartwatchConnection,
  WearableProvider,
} from '../types/health';
import { apiRequest } from '../lib/api';
import { evaluateMeasurementRange, formatMetricLabel } from '../lib/healthRanges';
import { useLanguage } from '../lib/LanguageContext';
import { ReadAloudButton } from '../components/VoiceMicButton';
import { addHealthMeasurement, saveSmartwatchConnection } from '../services/firestoreService';
import { TrendChart } from '../components/TrendChart';

interface ConnectorSpec {
  provider: WearableProvider;
  name: string;
  manufacturer: string;
  browserDirect: boolean;
  supportedMetrics: string[];
  configurationRequired: string;
}

interface AiWearableFinding {
  metricType: string;
  status: 'within_expected' | 'outside_expected' | 'requires_attention';
  patternType: 'one_time_reading' | 'repeated_pattern' | 'baseline_stable';
  plainEnglishExplanation: string;
  nextSteps: string;
}

interface AiWearableAnalysis {
  overallStatus: string;
  headline: string;
  trendSummary: string;
  findings: AiWearableFinding[];
}

interface SmartwatchViewProps {
  profile: PatientProfile;
  connections: SmartwatchConnection[];
  measurements: HealthMeasurement[];
  onAiProcessingChange: (processing: boolean) => void;
}

export function SmartwatchView({
  profile,
  connections,
  measurements,
  onAiProcessingChange,
}: SmartwatchViewProps) {
  const { t, meta } = useLanguage();
  const [connectors, setConnectors] = useState<ConnectorSpec[]>([]);
  const [bleStatus, setBleStatus] = useState<string | null>(null);
  const [bleDevice, setBleDevice] = useState<{ disconnect: () => void } | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [aiAnalysis, setAiAnalysis] = useState<AiWearableAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [trendRange, setTrendRange] = useState<'7d' | '30d'>('7d');
  const [error, setError] = useState<string | null>(null);

  // Verified manual device reading entry (e.g. home oximeter or smartwatch screen)
  const [manualMetric, setManualMetric] = useState<MetricType>('heart_rate');
  const [manualValue, setManualValue] = useState('');
  const [manualActivity, setManualActivity] = useState<'resting' | 'active' | 'sleeping'>('resting');
  const [manualSource, setManualSource] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    apiRequest<{ connectors: ConnectorSpec[] }>('/api/wearables/connectors', { method: 'GET' })
      .then((res) => setConnectors(res.connectors))
      .catch(() => {});
  }, []);

  const handleConnectPlatform = async (spec: ConnectorSpec) => {
    setError(null);
    const existing = connections.find((c) => c.provider === spec.provider);
    if (spec.provider === 'web_bluetooth_hr') {
      const nav = navigator as unknown as {
        bluetooth?: {
          requestDevice: (opts: { filters: Array<{ services: string[] }> }) => Promise<{
            name?: string;
            gatt?: {
              connect: () => Promise<{
                getPrimaryService: (svc: string) => Promise<{
                  getCharacteristic: (ch: string) => Promise<{
                    startNotifications: () => Promise<void>;
                    addEventListener: (
                      evt: string,
                      cb: (e: { target: { value: DataView } }) => void,
                    ) => void;
                  }>;
                }>;
              }>;
              disconnect: () => void;
            };
          }>;
        };
      };

      if (!nav.bluetooth) {
        setError(
          'Web Bluetooth is not supported in this browser. Use Chrome/Edge on desktop or Android, or import a wearable export file below.',
        );
        return;
      }

      try {
        setBleStatus('Requesting Bluetooth Heart Rate device...');
        const device = await nav.bluetooth.requestDevice({
          filters: [{ services: ['heart_rate'] }],
        });
        const server = await device.gatt?.connect();
        if (!server) throw new Error('GATT server unavailable on selected device.');
        const service = await server.getPrimaryService('heart_rate');
        const char = await service.getCharacteristic('heart_rate_measurement');
        await char.startNotifications();

        const deviceName = device.name || 'Bluetooth HR Sensor';
        const connId = await saveSmartwatchConnection(
          profile.uid,
          {
            provider: 'web_bluetooth_hr',
            deviceName,
            manufacturer: 'Bluetooth SIG 0x180D',
            status: 'connected',
            supportedMetrics: ['heart_rate'],
            lastSyncAt: new Date().toISOString(),
            syncNotes: 'Streaming live BLE Heart Rate notifications.',
          },
          existing?.id,
        );

        setBleDevice({ disconnect: () => device.gatt?.disconnect() });
        setBleStatus(`Live BLE connected to ${deviceName}`);

        let lastSavedAt = 0;
        char.addEventListener('characteristicvaluechanged', (evt) => {
          const dv = evt.target.value;
          const flags = dv.getUint8(0);
          const is16Bit = (flags & 0x01) !== 0;
          const bpm = is16Bit ? dv.getUint16(1, true) : dv.getUint8(1);
          const now = Date.now();
          if (now - lastSavedAt > 15000 && bpm > 25 && bpm < 240) {
            lastSavedAt = now;
            const evalRes = evaluateMeasurementRange('heart_rate', bpm, 'resting', profile);
            void addHealthMeasurement(profile.uid, {
              connectionId: connId,
              source: deviceName,
              metricType: 'heart_rate',
              value: bpm,
              unit: 'BPM',
              activityState: 'resting',
              rangeStatus: evalRes.status,
              rangeNote: evalRes.explanation,
              recordedAt: new Date().toISOString(),
            });
          }
        });
      } catch (err) {
        setBleStatus(null);
        setError(err instanceof Error ? err.message : 'Bluetooth pairing cancelled or failed.');
      }
      return;
    }

    // Platform API connectors (Google Health Connect, Apple HealthKit, Fitbit, Garmin, Withings)
    try {
      await saveSmartwatchConnection(
        profile.uid,
        {
          provider: spec.provider,
          deviceName: spec.name,
          manufacturer: spec.manufacturer,
          status: 'pending_configuration',
          supportedMetrics: spec.supportedMetrics,
          lastSyncAt: new Date().toISOString(),
          syncNotes: spec.configurationRequired,
        },
        existing?.id,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save connector.');
    }
  };

  const handleToggleConnection = async (conn: SmartwatchConnection) => {
    setError(null);
    if (conn.provider === 'web_bluetooth_hr' && conn.status === 'connected') {
      bleDevice?.disconnect();
      setBleDevice(null);
      setBleStatus(null);
    }
    const nextStatus = conn.status === 'disconnected' ? 'pending_configuration' : 'disconnected';
    await saveSmartwatchConnection(
      profile.uid,
      {
        provider: conn.provider,
        deviceName: conn.deviceName,
        manufacturer: conn.manufacturer,
        status: nextStatus,
        supportedMetrics: conn.supportedMetrics,
        lastSyncAt: conn.lastSyncAt,
        syncNotes: conn.syncNotes,
      },
      conn.id,
    );
  };

  const handleImportExport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError(null);
    setImportMessage(null);
    onAiProcessingChange(true);
    try {
      const rawText = await file.text();
      const sourceName = file.name.replace(/\.[^.]+$/, '');
      const parsed = await apiRequest<{
        supportedMetricsDetected: string[];
        measurements: Array<{
          metricType: MetricType;
          value: number;
          unit: string;
          activityState: 'resting' | 'active' | 'sleeping' | 'unknown';
          rangeStatus: 'within_expected' | 'outside_expected' | 'requires_attention';
          rangeNote?: string;
          recordedAt: string;
        }>;
        parsingNotes: string;
      }>('/api/wearables/parse-export', {
        body: {
          rawText,
          fileName: file.name,
          sourceName,
          patientContext: {
            age: profile.age,
            existingConditions: profile.existingConditions,
            targetRestingHrMin: profile.targetRestingHrMin,
            targetRestingHrMax: profile.targetRestingHrMax,
          },
        },
      });

      const items = (parsed.measurements ?? []).slice(0, 25);
      for (const item of items) {
        const evaluated = evaluateMeasurementRange(
          item.metricType,
          item.value,
          item.activityState,
          profile,
        );
        await addHealthMeasurement(profile.uid, {
          source: `Imported: ${file.name}`,
          metricType: item.metricType,
          value: item.value,
          unit: item.unit,
          activityState: item.activityState,
          rangeStatus: evaluated.status,
          rangeNote: item.rangeNote || evaluated.explanation,
          recordedAt: item.recordedAt,
        });
      }

      setImportMessage(
        `Imported ${items.length} verified readings from ${file.name}. ${parsed.parsingNotes}`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not parse health export file.');
    } finally {
      setImporting(false);
      onAiProcessingChange(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numVal = Number(manualValue);
    if (!Number.isFinite(numVal)) return;
    setSavingManual(true);
    setError(null);
    try {
      const unitMap: Record<MetricType, string> = {
        heart_rate: 'BPM',
        resting_heart_rate: 'BPM',
        spo2: '%',
        steps: 'steps',
        calories: 'kcal',
        sleep_duration: 'hrs',
        sleep_quality: 'score',
        exercise_duration: 'min',
        ecg_summary: 'ms',
        blood_pressure_systolic: 'mmHg',
        blood_pressure_diastolic: 'mmHg',
      };
      const evalRes = evaluateMeasurementRange(manualMetric, numVal, manualActivity, profile);
      await addHealthMeasurement(profile.uid, {
        source: manualSource.trim() || 'Patient Verified Device Entry',
        metricType: manualMetric,
        value: numVal,
        unit: unitMap[manualMetric],
        activityState: manualActivity,
        rangeStatus: evalRes.status,
        rangeNote: evalRes.explanation,
        recordedAt: new Date().toISOString().slice(0, 16),
      });
      setManualValue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save measurement.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleRunAiAnalysis = async () => {
    if (measurements.length === 0) {
      setError('Record or import wearable measurements first before running trend analysis.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    onAiProcessingChange(true);
    try {
      const res = await apiRequest<AiWearableAnalysis>('/api/ai/analyze-wearables', {
        body: {
          patientContext: {
            age: profile.age,
            existingConditions: profile.existingConditions,
            dailyActivities: profile.dailyActivities,
            targetRestingHrMin: profile.targetRestingHrMin,
            targetRestingHrMax: profile.targetRestingHrMax,
          },
          measurements: measurements.slice(0, 40),
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });
      setAiAnalysis(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI wearable analysis failed.');
    } finally {
      setAnalyzing(false);
      onAiProcessingChange(false);
    }
  };

  const filteredMeasurements = useMemo(() => {
    const days = trendRange === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 86400000;
    return measurements.filter((m) => {
      const ts = Date.parse(m.recordedAt);
      return Number.isNaN(ts) || ts >= cutoff;
    });
  }, [measurements, trendRange]);

  const hrSeries = useMemo(
    () =>
      filteredMeasurements
        .filter((m) => m.metricType === 'heart_rate' || m.metricType === 'resting_heart_rate')
        .slice(0, 24)
        .reverse()
        .map((m) => ({
          label: m.recordedAt.slice(5, 16).replace('T', ' '),
          value: m.value,
          unit: m.unit,
          source: m.source,
          status: m.rangeStatus,
        })),
    [filteredMeasurements],
  );

  const activitySeries = useMemo(
    () =>
      filteredMeasurements
        .filter((m) => m.metricType === 'steps' || m.metricType === 'sleep_duration')
        .slice(0, 24)
        .reverse()
        .map((m) => ({
          label: m.recordedAt.slice(5, 10),
          value: m.value,
          unit: m.unit,
          source: m.source,
          status: m.rangeStatus,
        })),
    [filteredMeasurements],
  );

  const statusBadgeStyle = (status: string) => {
    if (status === 'requires_attention') return 'text-rose-300 border-rose-500/40 bg-rose-950/35';
    if (status === 'outside_expected') return 'text-amber-300 border-amber-500/40 bg-amber-950/35';
    return 'text-emerald-300 border-emerald-500/35 bg-emerald-950/35';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div>
          <h2 className="text-xl font-bold text-emerald-50">{t.smartwatchTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">
            {t.smartwatchSubtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,.xml,.txt"
            onChange={handleImportExport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-black/40 px-4 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/15 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            {importing ? 'Reading Watch File...' : 'Upload Watch File (CSV/JSON/XML)'}
          </button>
          <button
            type="button"
            onClick={handleRunAiAnalysis}
            disabled={analyzing}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${analyzing ? 'animate-spin' : ''}`} />
            {analyzing ? 'Checking Numbers...' : 'Check My Numbers Simply'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {bleStatus && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/45 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2">
          <Bluetooth className="w-4 h-4 text-emerald-400" />
          {bleStatus}
        </div>
      )}
      {importMessage && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-100">
          {importMessage}
        </div>
      )}

      {/* Platform & Device Connectors */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {connectors.map((spec) => {
          const activeConn = connections.find((c) => c.provider === spec.provider);
          const isConnected = activeConn?.status === 'connected';
          const isConfigured = activeConn && activeConn.status !== 'disconnected';
          return (
            <div
              key={spec.provider}
              className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-emerald-50">{spec.name}</h3>
                    <p className="text-[11px] text-emerald-300/60">{spec.manufacturer}</p>
                  </div>
                  <Watch className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>
                <p className="text-xs text-emerald-200/75 leading-relaxed">
                  {spec.configurationRequired}
                </p>
                <p className="text-[11px] text-emerald-300/60">
                  Supported: {spec.supportedMetrics.map((m) => m.replace(/_/g, ' ')).join(' · ')}
                </p>
              </div>

              <div className="pt-3 border-t border-emerald-500/15 flex items-center justify-between gap-3">
                <span className="text-[11px] font-mono-tabular text-emerald-300/75">
                  {isConnected
                    ? 'Connected (Live)'
                    : activeConn?.status === 'pending_configuration'
                      ? 'Bridge / Export Ready'
                      : activeConn?.status === 'disconnected'
                        ? 'Disconnected'
                        : 'Not Linked'}
                </span>
                <div className="flex items-center gap-2">
                  {isConfigured && activeConn && (
                    <button
                      type="button"
                      onClick={() => handleToggleConnection(activeConn)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 px-2.5 py-1.5 text-xs text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      {activeConn.status === 'disconnected' ? 'Reconnect' : 'Disconnect'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleConnectPlatform(spec)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-3 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
                  >
                    {spec.browserDirect ? <Bluetooth className="w-3.5 h-3.5" /> : <PlugZap className="w-3.5 h-3.5" />}
                    {spec.browserDirect ? 'Pair BLE' : activeConn ? 'Configure' : 'Connect'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Simple Watch Reading Check */}
      {aiAnalysis && (
        <div className="rounded-xl border border-emerald-500/30 bg-[#06120e]/95 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-emerald-50">{aiAnalysis.headline}</h3>
              <p className="text-sm text-emerald-200/85 mt-1">{aiAnalysis.trendSummary}</p>
            </div>
            <div className="flex items-center gap-2">
              <ReadAloudButton text={`${aiAnalysis.headline}. ${aiAnalysis.trendSummary}`} />
              <span className={`px-3 py-1 rounded-lg border text-xs font-medium ${statusBadgeStyle(aiAnalysis.overallStatus)}`}>
                {aiAnalysis.overallStatus === 'within_expected'
                  ? t.statusNormal
                  : aiAnalysis.overallStatus === 'outside_expected'
                    ? t.statusOutside
                    : t.statusCheckDoctor}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {aiAnalysis.findings.map((f, i) => (
              <div
                key={i}
                className="rounded-lg border border-emerald-500/20 bg-black/35 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-100 capitalize">
                    {f.metricType.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-emerald-300/75">
                    {f.patternType.replace(/_/g, ' ')} · {f.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-emerald-100/80 leading-relaxed">{f.plainEnglishExplanation}</p>
                <p className="text-[11px] text-emerald-300/75">Next step: {f.nextSteps}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Charts + Verified Device Entry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-emerald-100">Historical Wearable Trends</h3>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-black/40 border border-emerald-500/20">
              <button
                type="button"
                onClick={() => setTrendRange('7d')}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${trendRange === '7d' ? 'bg-emerald-500 text-emerald-950' : 'text-emerald-200'}`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setTrendRange('30d')}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${trendRange === '30d' ? 'bg-emerald-500 text-emerald-950' : 'text-emerald-200'}`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TrendChart
              title="Heart Rate Readings"
              subtitle="Resting & active BPM"
              points={hrSeries}
              referenceBand={{
                min: profile.targetRestingHrMin ?? 55,
                max: profile.targetRestingHrMax ?? 95,
                label: `${profile.targetRestingHrMin ?? 55}–${profile.targetRestingHrMax ?? 95} BPM`,
              }}
            />
            <TrendChart
              title="Activity & Sleep Metrics"
              subtitle="Steps and sleep hours"
              points={activitySeries}
              accentColor="#34d399"
            />
          </div>
        </div>

        {/* Type a Reading From Your Meter */}
        <form
          onSubmit={handleManualSubmit}
          className="lg:col-span-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4"
        >
          <div>
            <h3 className="text-base font-semibold text-emerald-100">Type a Reading From Your Meter</h3>
            <p className="text-xs text-emerald-300/70 mt-0.5">
              Type a real number you just saw on your watch, finger oxygen clip, or blood pressure cuff.
            </p>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-emerald-200/80">Measurement Type</span>
            <select
              value={manualMetric}
              onChange={(e) => setManualMetric(e.target.value as MetricType)}
              className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-xs text-emerald-50"
            >
              <option value="heart_rate">Heart Rate (BPM)</option>
              <option value="resting_heart_rate">Resting Heart Rate (BPM)</option>
              <option value="spo2">Blood Oxygen SpO2 (%)</option>
              <option value="steps">Daily Steps</option>
              <option value="calories">Calories Burned (kcal)</option>
              <option value="sleep_duration">Sleep Duration (hrs)</option>
              <option value="exercise_duration">Exercise Duration (min)</option>
              <option value="blood_pressure_systolic">Systolic BP (mmHg)</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="text-emerald-200/80">Observed Value</span>
              <input
                type="number"
                step="0.1"
                required
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                placeholder="72"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-xs font-mono-tabular text-emerald-50"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-emerald-200/80">Activity State</span>
              <select
                value={manualActivity}
                onChange={(e) => setManualActivity(e.target.value as 'resting' | 'active' | 'sleeping')}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-xs text-emerald-50"
              >
                <option value="resting">Resting</option>
                <option value="active">Exercising / Active</option>
                <option value="sleeping">Sleeping</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="text-emerald-200/80">Device Source Name</span>
            <input
              type="text"
              value={manualSource}
              onChange={(e) => setManualSource(e.target.value)}
              placeholder="e.g., Apple Watch Series 10 / Pulse Oximeter"
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-xs text-emerald-50"
            />
          </label>
          <button
            type="submit"
            disabled={savingManual}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {savingManual ? 'Recording...' : 'Record Verified Measurement'}
          </button>
        </form>
      </div>

      {/* Recorded Readings Table */}
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
        <h3 className="text-sm font-semibold text-emerald-100">Previous Readings & Range Verification</h3>
        {measurements.length === 0 ? (
          <p className="text-xs text-emerald-300/60">
            No wearable measurements stored yet. Pair a live Bluetooth sensor, import an export file, or record a device reading above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-emerald-500/15 text-emerald-300/65">
                  <th className="py-2 pr-4 font-medium">Metric</th>
                  <th className="py-2 pr-4 font-medium">Value</th>
                  <th className="py-2 pr-4 font-medium">State</th>
                  <th className="py-2 pr-4 font-medium">Range Status</th>
                  <th className="py-2 pr-4 font-medium">Source</th>
                  <th className="py-2 font-medium text-right">Recorded At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-500/10">
                {measurements.slice(0, 20).map((m) => (
                  <tr key={m.id} className="hover:bg-emerald-500/5">
                    <td className="py-2.5 pr-4 font-medium text-emerald-50">
                      {formatMetricLabel(m.metricType)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-tabular font-semibold text-emerald-200">
                      {m.value} {m.unit}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-emerald-300/75">{m.activityState}</td>
                    <td className="py-2.5 pr-4">
                      <span className="inline-flex items-center gap-1 text-xs">
                        {m.rangeStatus === 'within_expected' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        <span
                          className={
                            m.rangeStatus === 'requires_attention'
                              ? 'text-rose-300'
                              : m.rangeStatus === 'outside_expected'
                                ? 'text-amber-300'
                                : 'text-emerald-300'
                          }
                        >
                          {m.rangeStatus.replace(/_/g, ' ')}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-emerald-300/70">{m.source}</td>
                    <td className="py-2.5 text-right font-mono-tabular text-emerald-300/65">
                      {m.recordedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
