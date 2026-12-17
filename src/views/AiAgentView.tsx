import { useState } from 'react';
import { Send, Bot, Sparkles, Upload, FileText, MessageCircleQuestion } from 'lucide-react';
import type {
  AiThreadMessage,
  AppointmentRecord,
  HealthMeasurement,
  MedicalReport,
  MedicationLog,
  MedicineSchedule,
  NutritionPlan,
  PatientProfile,
  PrescriptionRecord,
  ReportCategory,
  ReportKeyValue,
  SmartwatchConnection,
} from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import {
  saveAiMessage,
  saveMedicalReport,
  saveNutritionPlan,
  savePrescription,
} from '../services/firestoreService';
import { ReadAloudButton, VoiceMicButton } from '../components/VoiceMicButton';

interface AiAgentViewProps {
  profile: PatientProfile;
  connections: SmartwatchConnection[];
  measurements: HealthMeasurement[];
  reports: MedicalReport[];
  prescriptions: PrescriptionRecord[];
  medicines: MedicineSchedule[];
  medicationLogs: MedicationLog[];
  appointments: AppointmentRecord[];
  nutritionPlans: NutritionPlan[];
  messages: AiThreadMessage[];
  onAiProcessingChange: (processing: boolean) => void;
}

interface KeyPointsResponse {
  whatIsGood: string[];
  whatNeedsCare: string[];
  shortVoiceAnswer: string;
  suggestedDoctorQuestion?: string;
}

interface ReportAnalysisResponse {
  title: string;
  category: ReportCategory;
  labName?: string;
  reportDate: string;
  extractedSummary: string;
  keyValues: ReportKeyValue[];
  aiExplanation: string;
  trendComparison: string;
  followUpSuggestion: string;
  extractedPrescriptions?: Array<{
    medicineName: string;
    dosage: string;
    frequency: string;
    duration?: string;
    prescribedFor?: string;
    prescribedBy?: string;
    prescribedDate?: string;
    prescriptionStatus: 'active' | 'previous' | 'discontinued' | 'unknown';
    instructions?: string;
  }>;
  nutritionInsights?: Array<{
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
}

export function AiAgentView({
  profile,
  connections,
  measurements,
  reports,
  prescriptions,
  medicines,
  medicationLogs,
  appointments,
  nutritionPlans,
  messages,
  onAiProcessingChange,
}: AiAgentViewProps) {
  const { t, meta } = useLanguage();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggestedPrompts = [t.agentPrompt1, t.agentPrompt2, t.agentPrompt3, t.agentPrompt4];
  const orderedMessages = [...messages].reverse();

  const sendPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setInput('');
    setSending(true);
    setError(null);
    onAiProcessingChange(true);

    try {
      await saveAiMessage(profile.uid, { role: 'user', content: trimmed });

      const patientContext = {
        profile: {
          patientId: profile.patientId,
          age: profile.age,
          bloodGroup: profile.bloodGroup,
          heightCm: profile.heightCm,
          weightKg: profile.weightKg,
          allergies: profile.allergies,
          existingConditions: profile.existingConditions,
          previousSurgeries: profile.previousSurgeries,
          dailyActivities: profile.dailyActivities,
          targetRestingHrMin: profile.targetRestingHrMin,
          targetRestingHrMax: profile.targetRestingHrMax,
        },
        smartwatchConnections: connections.map((c) => ({
          deviceName: c.deviceName,
          status: c.status,
          lastSyncAt: c.lastSyncAt,
        })),
        recentMeasurements: measurements.slice(0, 20).map((m) => ({
          metricType: m.metricType,
          value: m.value,
          unit: m.unit,
          activityState: m.activityState,
          rangeStatus: m.rangeStatus,
          source: m.source,
          recordedAt: m.recordedAt,
        })),
        medicalReports: reports.slice(0, 8).map((r) => ({
          title: r.title,
          category: r.category,
          reportDate: r.reportDate,
          extractedSummary: r.extractedSummary,
          keyValues: r.keyValues,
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
        activeMedicineSchedules: medicines.slice(0, 10).map((m) => ({
          medicineName: m.medicineName,
          dosage: m.dosage,
          scheduledTime: m.scheduledTime,
          prescriptionStatus: m.prescriptionStatus,
        })),
        recentMedicationLogs: medicationLogs.slice(0, 10).map((l) => ({
          medicineName: l.medicineName,
          status: l.status,
          scheduledFor: l.scheduledFor,
        })),
        upcomingAppointments: appointments
          .filter((a) => a.status === 'upcoming')
          .slice(0, 5)
          .map((a) => ({
            doctorName: a.doctorName,
            specialty: a.specialty,
            appointmentDate: a.appointmentDate,
            reason: a.reason,
          })),
        nutritionPlans: nutritionPlans.slice(0, 6).map((n) => ({
          nutrientName: n.nutrientName,
          latestValue: n.latestValue,
          status: n.status,
          recommendedFoods: n.recommendedFoods,
          previousPrescriptionNote: n.previousPrescriptionNote,
        })),
      };

      const res = await apiRequest<{
        reply: string;
        sourcesUsed: string[];
        suggestedFollowUp?: string;
        alertLevel: string;
      }>('/api/ai/agent', {
        body: {
          message: trimmed,
          conversationHistory: orderedMessages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          patientContext,
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const fullReply = res.suggestedFollowUp
        ? `${res.reply}\n\n${res.suggestedFollowUp}`
        : res.reply;

      await saveAiMessage(profile.uid, {
        role: 'assistant',
        content: fullReply,
        sourcesUsed: res.sourcesUsed ?? [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach Health Helper right now.');
    } finally {
      setSending(false);
      onAiProcessingChange(false);
    }
  };

  const handleAskKeyPointsForFile = async (report: MedicalReport) => {
    if (sending || uploadingFile) return;
    setSending(true);
    setError(null);
    onAiProcessingChange(true);
    try {
      await saveAiMessage(profile.uid, {
        role: 'user',
        content: `Please share only the key points for "${report.title}" (${report.reportDate}): what looks good and what needs care.`,
      });
      const kp = await apiRequest<KeyPointsResponse>('/api/ai/file-key-points', {
        body: {
          report: {
            title: report.title,
            category: report.category,
            reportDate: report.reportDate,
            extractedSummary: report.extractedSummary,
            keyValues: report.keyValues,
            aiExplanation: report.aiExplanation,
            followUpSuggestion: report.followUpSuggestion,
          },
          patientContext: {
            age: profile.age,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const formatted = [
        kp.shortVoiceAnswer,
        '',
        'What Looks Good:',
        ...(kp.whatIsGood.length > 0
          ? kp.whatIsGood.map((x) => `• ${x}`)
          : ['• Normal values noted in your report.']),
        '',
        'What Needs To Be Taken Care Of:',
        ...(kp.whatNeedsCare.length > 0
          ? kp.whatNeedsCare.map((x) => `• ${x}`)
          : ['• Nothing urgent stands out right now.']),
        kp.suggestedDoctorQuestion ? `\nTip to ask your doctor: ${kp.suggestedDoctorQuestion}` : '',
      ]
        .filter((s) => s !== undefined)
        .join('\n');

      await saveAiMessage(profile.uid, {
        role: 'assistant',
        content: formatted,
        sourcesUsed: [report.title],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to summarize key points.');
    } finally {
      setSending(false);
      onAiProcessingChange(false);
    }
  };

  const handleUploadFileInHelper = async (file: File) => {
    if (file.size > 9 * 1024 * 1024) {
      setError('File is larger than 9 MB. Please upload a smaller PDF or photo.');
      return;
    }
    setUploadingFile(true);
    setError(null);
    onAiProcessingChange(true);

    try {
      let fileBase64: string | undefined;
      const mimeType = file.type || 'application/octet-stream';
      let textContent = '';

      if (mimeType.startsWith('text/')) {
        textContent = await file.text();
      } else {
        fileBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('Could not read uploaded file.'));
          reader.readAsDataURL(file);
        });
      }

      await saveAiMessage(profile.uid, {
        role: 'user',
        content: `Uploaded file: ${file.name} — please check it and explain the key points.`,
      });

      const analysis = await apiRequest<ReportAnalysisResponse>('/api/ai/analyze-report', {
        body: {
          fileBase64,
          mimeType,
          textContent,
          fileName: file.name,
          reportDate: new Date().toISOString().slice(0, 10),
          patientContext: {
            patientId: profile.patientId,
            age: profile.age,
            bloodGroup: profile.bloodGroup,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
          },
          previousReports: reports.slice(0, 5).map((r) => ({
            title: r.title,
            category: r.category,
            reportDate: r.reportDate,
            keyValues: r.keyValues,
            extractedSummary: r.extractedSummary,
          })),
          existingPrescriptions: prescriptions.slice(0, 10),
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const savedId = await saveMedicalReport(profile.uid, {
        patientId: profile.patientId,
        title: analysis.title || file.name,
        category: analysis.category || 'Other Reports',
        reportDate: analysis.reportDate || new Date().toISOString().slice(0, 10),
        labName: analysis.labName,
        fileName: file.name,
        mimeType: file.type,
        extractedSummary: analysis.extractedSummary || 'Uploaded report analyzed.',
        keyValues: analysis.keyValues ?? [],
        aiExplanation: analysis.aiExplanation,
        trendComparison: analysis.trendComparison,
        followUpSuggestion: analysis.followUpSuggestion,
      });

      for (const rx of analysis.extractedPrescriptions ?? []) {
        await savePrescription(profile.uid, {
          medicineName: rx.medicineName,
          dosage: rx.dosage || 'As directed',
          frequency: rx.frequency || 'As prescribed',
          duration: rx.duration,
          prescribedFor: rx.prescribedFor,
          prescribedBy: rx.prescribedBy,
          prescribedDate: rx.prescribedDate || analysis.reportDate,
          prescriptionStatus: rx.prescriptionStatus || 'previous',
          linkedReportId: savedId,
          instructions: rx.instructions,
        });
      }

      for (const nut of analysis.nutritionInsights ?? []) {
        await saveNutritionPlan(profile.uid, {
          nutrientName: nut.nutrientName,
          latestValue: nut.latestValue,
          referenceRange: nut.referenceRange,
          previousValue: nut.previousValue,
          status: nut.status,
          recommendedFoods: nut.recommendedFoods ?? [],
          aiExplanation: nut.aiExplanation,
          followUpSuggestion: nut.followUpSuggestion,
          previousPrescriptionNote: nut.previousPrescriptionNote,
        });
      }

      const kp = await apiRequest<KeyPointsResponse>('/api/ai/file-key-points', {
        body: {
          report: {
            title: analysis.title || file.name,
            category: analysis.category,
            reportDate: analysis.reportDate,
            extractedSummary: analysis.extractedSummary,
            keyValues: analysis.keyValues ?? [],
            aiExplanation: analysis.aiExplanation,
            followUpSuggestion: analysis.followUpSuggestion,
          },
          patientContext: {
            age: profile.age,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const formatted = [
        `Saved "${analysis.title || file.name}" to your reports.`,
        '',
        kp.shortVoiceAnswer,
        '',
        'What Looks Good:',
        ...(kp.whatIsGood.length > 0
          ? kp.whatIsGood.map((x) => `• ${x}`)
          : ['• Normal values noted in your file.']),
        '',
        'What Needs To Be Taken Care Of:',
        ...(kp.whatNeedsCare.length > 0
          ? kp.whatNeedsCare.map((x) => `• ${x}`)
          : ['• Nothing urgent stands out right now.']),
        kp.suggestedDoctorQuestion ? `\nTip to ask your doctor: ${kp.suggestedDoctorQuestion}` : '',
      ]
        .filter((s) => s !== undefined)
        .join('\n');

      await saveAiMessage(profile.uid, {
        role: 'assistant',
        content: formatted,
        sourcesUsed: [analysis.title || file.name],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload and read that file.');
    } finally {
      setUploadingFile(false);
      onAiProcessingChange(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left Context, Upload & Uploaded Files List */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-50">
            <Bot className="w-4 h-4 text-emerald-400" />
            {t.agentContextTitle}
          </div>
          <p className="text-xs text-emerald-300/75 leading-relaxed">{t.agentContextDesc}</p>

          {/* Direct File Upload Inside Helper */}
          <label className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{uploadingFile ? 'Reading Uploaded File...' : 'Upload Report or File Here'}</span>
            <input
              type="file"
              accept=".pdf,image/*,.txt"
              disabled={uploadingFile || sending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFileInHelper(f);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5 text-xs pt-1">
            <div className="rounded-lg border border-emerald-500/15 bg-black/30 p-3">
              <span className="text-emerald-300/70">{t.navSmartwatch}</span>
              <p className="font-mono-tabular text-base font-bold text-emerald-100 mt-0.5">
                {measurements.length}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-500/15 bg-black/30 p-3">
              <span className="text-emerald-300/70">{t.myReportsTitle}</span>
              <p className="font-mono-tabular text-base font-bold text-emerald-100 mt-0.5">
                {reports.length}
              </p>
            </div>
          </div>
        </div>

        {/* Uploaded Files — Ask About This Column */}
        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-2.5">
          <p className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-emerald-400" />
            Uploaded Files · Ask Key Points
          </p>
          {reports.length === 0 ? (
            <p className="text-xs text-emerald-300/65">
              Upload a report above and Health Helper will explain what looks good and what needs care.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {reports.slice(0, 8).map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-lg border border-emerald-500/15 bg-black/35 p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-50 truncate">{rep.title}</p>
                    <p className="text-[11px] text-emerald-300/65 truncate">
                      {rep.reportDate} · {rep.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={sending || uploadingFile}
                    onClick={() => void handleAskKeyPointsForFile(rep)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer disabled:opacity-50"
                  >
                    <MessageCircleQuestion className="w-3 h-3 text-emerald-300" />
                    Ask About This
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-2.5">
          <p className="text-xs font-semibold text-emerald-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            {t.agentQuickQuestions}
          </p>
          {suggestedPrompts.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={sending || uploadingFile}
              onClick={() => sendPrompt(prompt)}
              className="w-full text-left rounded-lg border border-emerald-500/15 bg-black/35 px-3 py-2.5 text-xs text-emerald-100/90 hover:border-emerald-400/40 hover:bg-emerald-500/10 transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Workspace with Upload Button, Voice Input & Read Aloud */}
      <div className="lg:col-span-8 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 flex flex-col h-[680px]">
        <div className="px-5 py-4 border-b border-emerald-500/15 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-emerald-50">{t.agentTitle}</h2>
            <p className="text-xs text-emerald-300/70">{t.agentSubtitle}</p>
          </div>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 cursor-pointer shrink-0">
            <Upload className="w-3.5 h-3.5 text-emerald-300" />
            <span>{uploadingFile ? 'Reading...' : 'Upload File'}</span>
            <input
              type="file"
              accept=".pdf,image/*,.txt"
              disabled={uploadingFile || sending}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadFileInHelper(f);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {orderedMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
              <Bot className="w-10 h-10 text-emerald-400/75" />
              <p className="text-base font-semibold text-emerald-100">{t.agentEmptyTitle}</p>
              <p className="text-sm text-emerald-300/75 leading-relaxed">{t.agentEmptyDesc}</p>
            </div>
          ) : (
            orderedMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-emerald-500 text-emerald-950 font-medium'
                      : 'border border-emerald-500/25 bg-black/45 text-emerald-50'
                  }`}
                >
                  {msg.content}
                </div>
                {msg.role === 'assistant' && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <ReadAloudButton text={msg.content} />
                    {msg.sourcesUsed && msg.sourcesUsed.length > 0 && (
                      <span className="text-[11px] text-emerald-300/60">
                        {msg.sourcesUsed.join(' · ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          {(sending || uploadingFile) && (
            <div className="text-sm text-emerald-300/85">
              {uploadingFile ? 'Reading your uploaded file and extracting key points...' : t.agentThinking}
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-2 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="p-4 border-t border-emerald-500/15 flex flex-wrap sm:flex-nowrap items-center gap-2.5"
        >
          <VoiceMicButton
            label={t.speakQuestion}
            onTranscript={(spoken) => {
              setError(null);
              setInput(spoken);
            }}
            onError={(msg) => setError(msg)}
          />
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.agentInputPlaceholder}
            className="flex-1 min-w-[200px] rounded-xl border border-emerald-500/25 bg-black/45 px-4 py-2.5 text-sm text-emerald-50 focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={sending || uploadingFile || !input.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {t.agentSend}
          </button>
        </form>
      </div>
    </div>
  );
}
