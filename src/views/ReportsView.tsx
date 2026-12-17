import { useMemo, useRef, useState } from 'react';
import {
  FolderOpen,
  Upload,
  Search,
  Download,
  Trash2,
  FileText,
  Sparkles,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  MessageCircleQuestion,
  Send,
} from 'lucide-react';
import type {
  MedicalReport,
  PatientProfile,
  PrescriptionRecord,
  ReportCategory,
  ReportKeyValue,
} from '../types/health';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import { ReadAloudButton, VoiceMicButton } from '../components/VoiceMicButton';
import {
  deleteMedicalReport,
  saveMedicalReport,
  saveNutritionPlan,
  savePrescription,
} from '../services/firestoreService';

const CATEGORIES: Array<'All' | ReportCategory> = [
  'All',
  'Blood Tests',
  'Haemoglobin',
  'Sugar Tests',
  'Lipid Profile',
  'Thyroid Tests',
  'Scans and X-rays',
  'Prescriptions',
  'General Checkups',
  'Other Reports',
];

interface ReportsViewProps {
  profile: PatientProfile;
  reports: MedicalReport[];
  prescriptions: PrescriptionRecord[];
  onAiProcessingChange: (processing: boolean) => void;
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

interface KeyPointsResponse {
  whatIsGood: string[];
  whatNeedsCare: string[];
  shortVoiceAnswer: string;
  suggestedDoctorQuestion?: string;
}

export function ReportsView({
  profile,
  reports,
  prescriptions,
  onAiProcessingChange,
}: ReportsViewProps) {
  const { t, meta } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<'All' | ReportCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [dateHint, setDateHint] = useState(new Date().toISOString().slice(0, 10));
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // "Ask About This" Key Points + Voice Assistant per uploaded file
  const [keyPointsCache, setKeyPointsCache] = useState<Record<string, KeyPointsResponse>>({});
  const [loadingKeyPointsId, setLoadingKeyPointsId] = useState<string | null>(null);
  const [fileQuestion, setFileQuestion] = useState('');
  const [askingVoiceError, setAskingVoiceError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (selectedCategory !== 'All' && r.category !== selectedCategory) return false;
      if (dateFilter && !r.reportDate.startsWith(dateFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          r.title.toLowerCase().includes(q) ||
          r.extractedSummary.toLowerCase().includes(q) ||
          (r.labName ?? '').toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [reports, selectedCategory, dateFilter, searchQuery]);

  const activeReport = useMemo(
    () =>
      filteredReports.find((r) => r.id === selectedReportId) ??
      filteredReports[0] ??
      null,
    [filteredReports, selectedReportId],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: reports.length };
    for (const r of reports) {
      counts[r.category] = (counts[r.category] ?? 0) + 1;
    }
    return counts;
  }, [reports]);

  const fileToBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Failed to read selected file.'));
      reader.readAsDataURL(file);
    });

  const handleAskAboutReport = async (report: MedicalReport, customQuestion?: string) => {
    setSelectedReportId(report.id);
    setAskingVoiceError(null);
    setLoadingKeyPointsId(report.id);
    onAiProcessingChange(true);
    try {
      const res = await apiRequest<KeyPointsResponse>('/api/ai/file-key-points', {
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
          question: customQuestion?.trim() || undefined,
          patientContext: {
            age: profile.age,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });
      setKeyPointsCache((prev) => ({ ...prev, [report.id]: res }));
      if (customQuestion?.trim()) setFileQuestion('');
    } catch (err) {
      setAskingVoiceError(err instanceof Error ? err.message : 'Unable to summarize key points.');
    } finally {
      setLoadingKeyPointsId(null);
      onAiProcessingChange(false);
    }
  };

  const handleAnalyzeAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && !pasteText.trim()) {
      setError('Select a PDF/image report or paste report text to analyze.');
      return;
    }
    if (selectedFile && selectedFile.size > 9 * 1024 * 1024) {
      setError('File exceeds 9 MB limit. Please upload a smaller PDF or image.');
      return;
    }

    setAnalyzing(true);
    setError(null);
    setStatusMsg(null);
    onAiProcessingChange(true);

    try {
      let fileBase64: string | undefined;
      let mimeType: string | undefined;
      let textContent = pasteText.trim();

      if (selectedFile) {
        mimeType = selectedFile.type || 'application/octet-stream';
        if (mimeType.startsWith('text/')) {
          const txt = await selectedFile.text();
          textContent = `${textContent}\n${txt}`.trim();
        } else {
          fileBase64 = await fileToBase64(selectedFile);
        }
      }

      const analysis = await apiRequest<ReportAnalysisResponse>('/api/ai/analyze-report', {
        body: {
          fileBase64,
          mimeType,
          textContent,
          fileName: selectedFile?.name ?? 'Clinical Note',
          reportDate: dateHint,
          patientContext: {
            patientId: profile.patientId,
            age: profile.age,
            bloodGroup: profile.bloodGroup,
            allergies: profile.allergies,
            existingConditions: profile.existingConditions,
          },
          previousReports: reports.slice(0, 6).map((r) => ({
            title: r.title,
            category: r.category,
            reportDate: r.reportDate,
            keyValues: r.keyValues,
            extractedSummary: r.extractedSummary,
          })),
          existingPrescriptions: prescriptions.slice(0, 12).map((p) => ({
            medicineName: p.medicineName,
            dosage: p.dosage,
            frequency: p.frequency,
            prescribedDate: p.prescribedDate,
            prescriptionStatus: p.prescriptionStatus,
            prescribedFor: p.prescribedFor,
          })),
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });

      const savedId = await saveMedicalReport(profile.uid, {
        patientId: profile.patientId,
        title: analysis.title || selectedFile?.name || 'Medical Report',
        category: analysis.category || 'Other Reports',
        reportDate: analysis.reportDate || dateHint,
        labName: analysis.labName,
        fileName: selectedFile?.name,
        mimeType: selectedFile?.type,
        extractedSummary: analysis.extractedSummary || 'Report analyzed.',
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
          prescribedDate: rx.prescribedDate || analysis.reportDate || dateHint,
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

      // Immediately prepare Key Points ("What looks good" / "What needs care") for the newly uploaded file
      try {
        const kp = await apiRequest<KeyPointsResponse>('/api/ai/file-key-points', {
          body: {
            report: {
              title: analysis.title || selectedFile?.name || 'Medical Report',
              category: analysis.category || 'Other Reports',
              reportDate: analysis.reportDate || dateHint,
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
        setKeyPointsCache((prev) => ({ ...prev, [savedId]: kp }));
      } catch {
        // Non-blocking; user can still click Ask About This anytime
      }

      setSelectedReportId(savedId);
      setShowUploadPanel(false);
      setSelectedFile(null);
      setPasteText('');
      setStatusMsg(
        `Saved under "${analysis.category}" with key points ready in "Ask About This".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report analysis failed.');
    } finally {
      setAnalyzing(false);
      onAiProcessingChange(false);
    }
  };

  const handleDownloadReport = (report: MedicalReport) => {
    const lines = [
      `HealthCare AI — Clinical Report Summary`,
      `Patient ID: ${profile.patientId} (${profile.fullName})`,
      `Title: ${report.title}`,
      `Category: ${report.category}`,
      `Date: ${report.reportDate}`,
      `Lab: ${report.labName ?? 'Not specified'}`,
      ``,
      `EXTRACTED SUMMARY`,
      report.extractedSummary,
      ``,
      `KEY VALUES`,
      ...(report.keyValues ?? []).map(
        (kv) => `- ${kv.name}: ${kv.value} ${kv.unit} (Ref: ${kv.referenceRange}) [${kv.status.toUpperCase()}]`,
      ),
      ``,
      `PLAIN-ENGLISH AI EXPLANATION`,
      report.aiExplanation ?? '',
      ``,
      `TREND COMPARISON`,
      report.trendComparison ?? '',
      ``,
      `FOLLOW-UP SUGGESTION`,
      report.followUpSuggestion ?? '',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_${report.reportDate}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeKeyPoints = activeReport ? keyPointsCache[activeReport.id] : undefined;
  const activeVoiceSummary = activeKeyPoints
    ? `${activeKeyPoints.shortVoiceAnswer}\nWhat looks good: ${(activeKeyPoints.whatIsGood ?? []).join('. ')}\nWhat needs care: ${(activeKeyPoints.whatNeedsCare ?? []).join('. ')}`
    : activeReport
      ? `${activeReport.extractedSummary}\n${activeReport.aiExplanation ?? ''}`
      : '';

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <div>
          <h2 className="text-xl font-bold text-emerald-50">{t.reportsTitle}</h2>
          <p className="text-sm text-emerald-300/75 mt-1">{t.reportsSubtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowUploadPanel((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          {showUploadPanel ? t.reportsCloseUpload : t.reportsUploadBtn}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/45 px-4 py-3 text-xs text-emerald-100">
          {statusMsg}
        </div>
      )}

      {/* Upload & AI Extraction Drawer */}
      {showUploadPanel && (
        <form
          onSubmit={handleAnalyzeAndSave}
          className="rounded-xl border border-emerald-400/30 bg-[#06120e]/95 p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-100">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Upload PDF / Photo or Paste Report Text
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Report File (PDF, PNG, JPG)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,image/*,.txt"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-emerald-200 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-500/20 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-emerald-100 hover:file:bg-emerald-500/30"
              />
              {selectedFile && (
                <p className="text-[11px] text-emerald-300/75">
                  Selected: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                </p>
              )}
            </div>
            <label className="space-y-1.5 text-xs">
              <span className="text-emerald-200/80">Report Date</span>
              <input
                type="date"
                value={dateHint}
                onChange={(e) => setDateHint(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-xs text-emerald-50"
              />
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                disabled={analyzing}
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-60"
              >
                {analyzing ? 'Reading & Finding Key Points...' : 'Upload & Explain Key Points'}
              </button>
            </div>
          </div>
          <label className="block space-y-1.5 text-xs">
            <span className="text-emerald-200/80">
              Optional Typed or Pasted Lab Results
            </span>
            <textarea
              rows={3}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste test numbers or doctor notes if you do not have a PDF/photo..."
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-xs text-emerald-50"
            />
          </label>
        </form>
      )}

      {/* Workspace Grid: Folders (2) · Uploaded Files w/ Ask About This Action (4) · Details + Ask About This Column (6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[560px]">
        {/* Folders */}
        <aside className="lg:col-span-2 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-3 space-y-1">
          <p className="px-2.5 py-2 text-xs font-semibold text-emerald-300/80 flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-emerald-400" />
            Folders
          </p>
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-50 font-semibold border border-emerald-400/30'
                    : 'text-emerald-200/75 hover:bg-emerald-500/10'
                }`}
              >
                <span className="truncate">{cat === 'All' ? 'All Files' : cat}</span>
                <span className="font-mono-tabular text-[11px] text-emerald-300/70">
                  {categoryCounts[cat] ?? 0}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Uploaded Files List — Every Uploaded File Has an "Ask About This" Column/Action */}
        <div className="lg:col-span-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-emerald-500/15 space-y-2">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-emerald-400/70 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.reportsSearchPlaceholder}
                  className="w-full rounded-lg border border-emerald-500/20 bg-black/40 pl-8 pr-3 py-1.5 text-xs text-emerald-50 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <VoiceMicButton
                compact
                label={t.speakToSearch}
                onTranscript={(spoken) => setSearchQuery(spoken)}
                onError={(msg) => setError(msg)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-emerald-400/70 shrink-0" />
              <input
                type="month"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="flex-1 rounded-lg border border-emerald-500/20 bg-black/40 px-2.5 py-1 text-xs text-emerald-100"
              />
              {dateFilter && (
                <button
                  type="button"
                  onClick={() => setDateFilter('')}
                  className="text-[11px] text-emerald-300 hover:text-emerald-100 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center justify-between px-1 pt-1 text-[11px] font-semibold text-emerald-300/75">
              <span>Uploaded File</span>
              <span>Ask About This</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-emerald-500/10">
            {filteredReports.length === 0 ? (
              <div className="p-6 text-center text-xs text-emerald-300/60">
                No uploaded files in this folder yet. Tap &quot;Add New Report&quot; to upload one.
              </div>
            ) : (
              filteredReports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                const abnormalCount = (rep.keyValues ?? []).filter(
                  (kv) => kv.status === 'low' || kv.status === 'high' || kv.status === 'critical',
                ).length;
                const isLoadingThis = loadingKeyPointsId === rep.id;
                return (
                  <div
                    key={rep.id}
                    className={`p-3 flex items-center justify-between gap-2.5 transition-colors ${
                      isSelected ? 'bg-emerald-500/15' : 'hover:bg-emerald-500/5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedReportId(rep.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-emerald-50 truncate">{rep.title}</p>
                      <p className="text-[11px] text-emerald-300/65 mt-0.5 truncate">
                        {rep.reportDate} · {rep.category}
                        {abnormalCount > 0 ? ` · ${abnormalCount} needs care` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={isLoadingThis}
                      onClick={() => void handleAskAboutReport(rep)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer disabled:opacity-60"
                    >
                      <MessageCircleQuestion className="w-3.5 h-3.5 text-emerald-300" />
                      {isLoadingThis ? 'Reading...' : 'Ask About This'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side: Report Numbers + Dedicated "Ask About This" Column (Key Points + Voice Assistant) */}
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4 overflow-y-auto">
          {!activeReport ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-emerald-300/60 py-16">
              <FileText className="w-8 h-8 text-emerald-400/50" />
              <p className="text-xs">Select or upload a file to see key points and ask by voice.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              {/* Column A: Uploaded File Summary & Numbers */}
              <div className="xl:col-span-6 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-emerald-500/15">
                  <div className="min-w-0">
                    <p className="text-[11px] text-emerald-300/70">
                      {activeReport.category} · {activeReport.reportDate}
                    </p>
                    <h3 className="text-base font-bold text-emerald-50 mt-0.5 truncate">
                      {activeReport.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownloadReport(activeReport)}
                      title="Download summary"
                      className="p-1.5 rounded-lg border border-emerald-500/25 text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMedicalReport(profile.uid, activeReport.id)}
                      title="Delete file"
                      className="p-1.5 rounded-lg border border-rose-500/25 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {(activeReport.keyValues ?? []).length > 0 && (
                  <div className="overflow-x-auto rounded-lg border border-emerald-500/15 bg-black/30">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-emerald-500/15 text-emerald-300/65">
                          <th className="p-2 font-medium">Test</th>
                          <th className="p-2 font-medium">Number</th>
                          <th className="p-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-500/10">
                        {activeReport.keyValues!.map((kv, idx) => (
                          <tr key={idx}>
                            <td className="p-2 font-medium text-emerald-50">{kv.name}</td>
                            <td className="p-2 font-mono-tabular text-emerald-100">
                              {kv.value} {kv.unit}
                            </td>
                            <td
                              className={`p-2 font-medium capitalize ${
                                kv.status === 'critical'
                                  ? 'text-rose-400'
                                  : kv.status === 'low' || kv.status === 'high'
                                    ? 'text-amber-300'
                                    : 'text-emerald-300'
                              }`}
                            >
                              {kv.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-1.5">
                  <h4 className="text-xs font-semibold text-emerald-200">File Summary</h4>
                  <p className="text-xs text-emerald-100/85 leading-relaxed">
                    {activeReport.extractedSummary}
                  </p>
                </div>

                {activeReport.followUpSuggestion && (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/25 p-3 space-y-1">
                    <h4 className="text-xs font-semibold text-emerald-200">Next Checkup Step</h4>
                    <p className="text-xs text-emerald-100/85 leading-relaxed">
                      {activeReport.followUpSuggestion}
                    </p>
                  </div>
                )}
              </div>

              {/* Column B: Dedicated "Ask About This" Key Points & Voice Assistant */}
              <div className="xl:col-span-6 rounded-xl border border-emerald-400/30 bg-[#05100c] p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/15 pb-2.5">
                  <h4 className="text-sm font-bold text-emerald-50 flex items-center gap-1.5">
                    <MessageCircleQuestion className="w-4 h-4 text-emerald-400" />
                    Ask About This (Key Points)
                  </h4>
                  {activeVoiceSummary && <ReadAloudButton text={activeVoiceSummary} />}
                </div>

                {!activeKeyPoints ? (
                  <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 text-center space-y-3">
                    <p className="text-xs text-emerald-200/85 leading-relaxed">
                      Tap below to see only the key points for <strong>{activeReport.title}</strong>: what looks good and what needs to be taken care of.
                    </p>
                    <button
                      type="button"
                      disabled={loadingKeyPointsId === activeReport.id}
                      onClick={() => void handleAskAboutReport(activeReport)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {loadingKeyPointsId === activeReport.id
                        ? 'Finding Key Points...'
                        : 'Show Only Key Points'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {activeKeyPoints.shortVoiceAnswer && (
                      <div className="rounded-lg border border-emerald-500/20 bg-black/40 p-3 text-xs text-emerald-50 leading-relaxed">
                        {activeKeyPoints.shortVoiceAnswer}
                      </div>
                    )}

                    {/* What Looks Good */}
                    <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/30 p-3 space-y-1.5">
                      <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        What Looks Good
                      </p>
                      {activeKeyPoints.whatIsGood.length === 0 ? (
                        <p className="text-xs text-emerald-200/75">
                          No specific normal items were listed in this note.
                        </p>
                      ) : (
                        <ul className="space-y-1 text-xs text-emerald-100/90 list-disc pl-4">
                          {activeKeyPoints.whatIsGood.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* What Needs Care */}
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/25 p-3 space-y-1.5">
                      <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        What Needs To Be Taken Care Of
                      </p>
                      {activeKeyPoints.whatNeedsCare.length === 0 ? (
                        <p className="text-xs text-emerald-100/85">
                          Nothing urgent stands out right now. Keep up your normal routine.
                        </p>
                      ) : (
                        <ul className="space-y-1 text-xs text-amber-100/95 list-disc pl-4">
                          {activeKeyPoints.whatNeedsCare.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {activeKeyPoints.suggestedDoctorQuestion && (
                      <p className="text-[11px] text-emerald-300/80">
                        <strong>Tip to ask your doctor:</strong> {activeKeyPoints.suggestedDoctorQuestion}
                      </p>
                    )}
                  </div>
                )}

                {/* Voice Assistant Input for Asking Questions About This File */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!fileQuestion.trim()) return;
                    void handleAskAboutReport(activeReport, fileQuestion);
                  }}
                  className="pt-2 border-t border-emerald-500/15 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-emerald-200/85">
                      Voice Assistant · Ask about this file
                    </span>
                    <VoiceMicButton
                      compact
                      label={t.speakQuestion}
                      onTranscript={(spoken) => {
                        setAskingVoiceError(null);
                        setFileQuestion(spoken);
                        void handleAskAboutReport(activeReport, spoken);
                      }}
                      onError={(msg) => setAskingVoiceError(msg)}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={fileQuestion}
                      onChange={(e) => setFileQuestion(e.target.value)}
                      placeholder="Speak or type a question about this file..."
                      className="flex-1 rounded-lg border border-emerald-500/25 bg-black/50 px-3 py-2 text-xs text-emerald-50"
                    />
                    <button
                      type="submit"
                      disabled={loadingKeyPointsId === activeReport.id || !fileQuestion.trim()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Ask
                    </button>
                  </div>
                  {askingVoiceError && (
                    <p className="text-[11px] text-rose-300">{askingVoiceError}</p>
                  )}
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
