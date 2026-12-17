import { useEffect, useMemo, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  History,
  LogOut,
  PhoneCall,
  Plus,
  Receipt,
  ShieldCheck,
  Upload,
  UserCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import {
  getBillPaid,
  getBillRemaining,
  recordSharedBillPayment,
  saveSharedClinicalReport,
  saveSharedHospitalBill,
  saveVerifiedHospital,
  subscribeHospitalRequestsForClinic,
  subscribeOwnerHospitals,
  subscribeSharedBillsForClinic,
  subscribeSharedReportsForClinic,
  updateHospitalAppointmentRequest,
} from '../services/firestoreService';
import type {
  HospitalAppointmentRequest,
  HospitalDirectoryRecord,
  HospitalFacilityType,
  ReportCategory,
  ReportKeyValue,
  SharedClinicalReport,
  SharedHospitalBill,
} from '../types/health';

interface ClinicPortalViewProps {
  user: User;
  onSwitchToPatientMode: () => void;
}

type ClinicTab = 'requests' | 'upload' | 'payments' | 'history';

interface SelectedPatientInfo {
  patientUid: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
}

const REPORT_CATEGORIES: ReportCategory[] = [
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

const SPECIALTY_CHIPS = [
  'General Checkup',
  'Blood & Lab Tests',
  'Heart Care',
  'Diabetes & Sugar Care',
  'X-Ray & Scans',
  'Bone & Joint Care',
];

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

export function ClinicPortalView({ user, onSwitchToPatientMode }: ClinicPortalViewProps) {
  const [myHospitals, setMyHospitals] = useState<HospitalDirectoryRecord[]>([]);
  const [hospitalsLoaded, setHospitalsLoaded] = useState(false);
  const [activeHospitalId, setActiveHospitalId] = useState<string>('');
  const [showRegisterForm, setShowRegisterForm] = useState(false);

  const [requests, setRequests] = useState<HospitalAppointmentRequest[]>([]);
  const [sharedReports, setSharedReports] = useState<SharedClinicalReport[]>([]);
  const [sharedBills, setSharedBills] = useState<SharedHospitalBill[]>([]);

  const [activeTab, setActiveTab] = useState<ClinicTab>('requests');
  const [selectedPatient, setSelectedPatient] = useState<SelectedPatientInfo | null>(null);

  // Verification / Registration State
  const [hospitalName, setHospitalName] = useState('');
  const [facilityType, setFacilityType] = useState<HospitalFacilityType>('Clinic');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [directorName, setDirectorName] = useState(user.displayName || '');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [specialties, setSpecialties] = useState<string[]>(['General Checkup', 'Blood & Lab Tests']);
  const [proofNotes, setProofNotes] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyErrors, setVerifyErrors] = useState<string[]>([]);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  // Upload Test File State (for selected user)
  const [repTitle, setRepTitle] = useState('');
  const [repCategory, setRepCategory] = useState<ReportCategory>('Blood Tests');
  const [repDate, setRepDate] = useState(new Date().toISOString().slice(0, 10));
  const [repSummary, setRepSummary] = useState('');
  const [repFile, setRepFile] = useState<File | null>(null);
  const [extractedKeys, setExtractedKeys] = useState<ReportKeyValue[]>([]);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  const [uploadingReport, setUploadingReport] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  // Bills & Payments State (for selected user)
  const [billService, setBillService] = useState('');
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10));
  const [billAmount, setBillAmount] = useState('');
  const [billPaidInit, setBillPaidInit] = useState('');
  const [billCurrency, setBillCurrency] = useState('INR');
  const [billRef, setBillRef] = useState('');
  const [savingBill, setSavingBill] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payReceipt, setPayReceipt] = useState('');
  const [payMsg, setPayMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const unsub1 = subscribeOwnerHospitals(user.uid, (rows) => {
      setMyHospitals(rows);
      setHospitalsLoaded(true);
      if (rows.length > 0 && !rows.some((r) => r.id === activeHospitalId)) {
        setActiveHospitalId(rows[0].id);
      }
    });
    const unsub2 = subscribeHospitalRequestsForClinic(user.uid, (rows) => {
      setRequests(rows);
    });
    const unsub3 = subscribeSharedReportsForClinic(user.uid, setSharedReports);
    const unsub4 = subscribeSharedBillsForClinic(user.uid, setSharedBills);

    return () => {
      unsub1();
      unsub2();
      unsub3();
      unsub4();
    };
  }, [user.uid, activeHospitalId]);

  const activeHospital = useMemo(
    () => myHospitals.find((h) => h.id === activeHospitalId) ?? myHospitals[0] ?? null,
    [myHospitals, activeHospitalId],
  );

  // Distinct patients who sent requests to this clinic
  const knownPatients = useMemo(() => {
    const map = new Map<string, SelectedPatientInfo>();
    for (const r of requests) {
      if (!map.has(r.patientUid)) {
        map.set(r.patientUid, {
          patientUid: r.patientUid,
          patientId: r.patientId,
          patientName: r.patientName,
          patientPhone: r.patientPhone || '',
        });
      }
    }
    return Array.from(map.values());
  }, [requests]);

  // Auto-select first patient if none chosen yet
  useEffect(() => {
    if (!selectedPatient && knownPatients.length > 0) {
      setSelectedPatient(knownPatients[0]);
    }
  }, [selectedPatient, knownPatients]);

  const selectedPatientRequests = useMemo(
    () => (selectedPatient ? requests.filter((r) => r.patientUid === selectedPatient.patientUid) : []),
    [requests, selectedPatient],
  );
  const selectedPatientReports = useMemo(
    () =>
      selectedPatient
        ? sharedReports.filter((r) => r.patientUid === selectedPatient.patientUid)
        : [],
    [sharedReports, selectedPatient],
  );
  const selectedPatientBills = useMemo(
    () =>
      selectedPatient
        ? sharedBills.filter((b) => b.patientUid === selectedPatient.patientUid)
        : [],
    [sharedBills, selectedPatient],
  );

  const selectedBillingSummary = useMemo(() => {
    const total = selectedPatientBills.reduce((sum, b) => sum + b.amount, 0);
    const paid = selectedPatientBills.reduce((sum, b) => sum + getBillPaid(b), 0);
    const remaining = selectedPatientBills.reduce((sum, b) => sum + getBillRemaining(b), 0);
    return { total, paid, remaining };
  }, [selectedPatientBills]);

  const toggleSpecialty = (spec: string) => {
    setSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((item) => item !== spec) : [...prev, spec],
    );
  };

  const handleVerifyAndAddHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyErrors([]);
    setVerifyNotice(null);
    setVerifying(true);
    try {
      let fileDataBase64: string | undefined;
      let fileMimeType: string | undefined;
      if (proofFile) {
        fileDataBase64 = await fileToBase64(proofFile);
        fileMimeType = proofFile.type || 'application/pdf';
      }

      const check = await apiRequest<{
        verified: boolean;
        checksPassed: string[];
        missingOrFlagged: string[];
        verificationSummary: string;
        suggestedSpecialties?: string[];
      }>('/api/clinic/verify-hospital', {
        body: {
          hospitalName: hospitalName.trim(),
          facilityType,
          registrationNumber: registrationNumber.trim(),
          directorName: directorName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          address: address.trim(),
          specialties,
          fileDataBase64,
          fileMimeType,
          proofNotes: proofNotes.trim(),
        },
      });

      if (!check.verified) {
        setVerifyErrors(
          check.missingOrFlagged?.length
            ? check.missingOrFlagged
            : [check.verificationSummary || 'Could not verify hospital credentials. Please check all fields.'],
        );
        return;
      }

      const combinedSpecs =
        specialties.length > 0
          ? specialties
          : check.suggestedSpecialties?.length
            ? check.suggestedSpecialties
            : ['General Checkup'];

      const newId = await saveVerifiedHospital(user.uid, {
        hospitalName: hospitalName.trim(),
        facilityType,
        registrationNumber: registrationNumber.trim(),
        directorName: directorName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address: address.trim(),
        specialties: combinedSpecs,
        verified: true,
        verificationSummary: check.verificationSummary || 'Verified medical facility',
      });

      setActiveHospitalId(newId);
      setShowRegisterForm(false);
      setVerifyNotice('Verified! Your hospital is now live in Patient Appointment Search.');
      setHospitalName('');
      setRegistrationNumber('');
      setPhone('');
      setAddress('');
      setProofNotes('');
      setProofFile(null);
    } catch (err) {
      setVerifyErrors([err instanceof Error ? err.message : 'Unable to verify hospital right now.']);
    } finally {
      setVerifying(false);
    }
  };

  const handleRequestAction = async (
    req: HospitalAppointmentRequest,
    status: 'accepted' | 'declined' | 'completed',
  ) => {
    setActionError(null);
    try {
      await updateHospitalAppointmentRequest(req.id, {
        status,
        hospitalNote:
          status === 'accepted'
            ? `Confirmed by ${req.hospitalName} for ${req.requestedDate} at ${req.requestedTime}`
            : status === 'declined'
              ? `Please call ${req.hospitalPhone || 'our reception'} to pick another time.`
              : `Visit marked completed by ${req.hospitalName}`,
      });
      setSelectedPatient({
        patientUid: req.patientUid,
        patientId: req.patientId,
        patientName: req.patientName,
        patientPhone: req.patientPhone || '',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update appointment request.');
    }
  };

  const handleAnalyzePatientFile = async (file: File) => {
    setRepFile(file);
    setAnalyzingFile(true);
    setActionError(null);
    try {
      const isText = file.type.startsWith('text/') || file.name.endsWith('.txt');
      const payload: Record<string, unknown> = {
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        reportTitle: repTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        reportDate: repDate,
        labName: activeHospital?.hospitalName || 'Clinic Lab',
      };
      if (isText) {
        payload.textContent = await file.text();
      } else {
        payload.fileDataBase64 = await fileToBase64(file);
      }

      const res = await apiRequest<{
        suggestedTitle?: string;
        category?: ReportCategory;
        extractedSummary?: string;
        keyValues?: ReportKeyValue[];
      }>('/api/ai/analyze-report', { body: payload });

      if (res.suggestedTitle && !repTitle.trim()) setRepTitle(res.suggestedTitle);
      if (res.category && REPORT_CATEGORIES.includes(res.category)) setRepCategory(res.category);
      if (res.extractedSummary) setRepSummary(res.extractedSummary);
      if (Array.isArray(res.keyValues)) setExtractedKeys(res.keyValues);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not auto-read file; you can still type the summary below.');
    } finally {
      setAnalyzingFile(false);
    }
  };

  const handleSendReportToPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHospital || !selectedPatient || !repTitle.trim() || !repSummary.trim()) return;
    setUploadingReport(true);
    setUploadMsg(null);
    setActionError(null);
    try {
      await saveSharedClinicalReport({
        hospitalId: activeHospital.id,
        hospitalOwnerUid: user.uid,
        hospitalName: activeHospital.hospitalName,
        patientUid: selectedPatient.patientUid,
        patientId: selectedPatient.patientId,
        patientName: selectedPatient.patientName,
        title: repTitle.trim(),
        category: repCategory,
        reportDate: repDate,
        labName: activeHospital.hospitalName,
        fileName: repFile?.name,
        mimeType: repFile?.type || undefined,
        extractedSummary: repSummary.trim(),
        keyValues: extractedKeys,
      });

      setUploadMsg(
        `Saved "${repTitle.trim()}" into ${selectedPatient.patientName}'s "${repCategory}" folder.`,
      );
      setRepTitle('');
      setRepSummary('');
      setRepFile(null);
      setExtractedKeys([]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send test file to patient.');
    } finally {
      setUploadingReport(false);
    }
  };

  const handleSendBillToPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeHospital || !selectedPatient || !billService.trim() || !billAmount) return;
    const total = Number(billAmount);
    const paidInit = Math.max(0, Number(billPaidInit) || 0);
    if (!Number.isFinite(total) || total <= 0) return;

    setSavingBill(true);
    setPayMsg(null);
    setActionError(null);
    try {
      await saveSharedHospitalBill({
        hospitalId: activeHospital.id,
        hospitalOwnerUid: user.uid,
        hospitalName: activeHospital.hospitalName,
        patientUid: selectedPatient.patientUid,
        patientId: selectedPatient.patientId,
        patientName: selectedPatient.patientName,
        serviceDescription: billService.trim(),
        billDate,
        amount: total,
        amountPaid: Math.min(total, paidInit),
        currency: billCurrency,
        paymentStatus: paidInit >= total ? 'paid' : paidInit > 0 ? 'partial' : 'pending',
        hospitalBillRef: billRef.trim() || undefined,
      });
      setBillService('');
      setBillAmount('');
      setBillPaidInit('');
      setBillRef('');
      setPayMsg(`Bill sent to ${selectedPatient.patientName}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send bill.');
    } finally {
      setSavingBill(false);
    }
  };

  const handleClinicRecordPayment = async (bill: SharedHospitalBill) => {
    const val = Number(payAmt);
    const rem = getBillRemaining(bill);
    if (!Number.isFinite(val) || val <= 0 || val > rem + 0.01) {
      setActionError(`Please enter a payment between 1 and ${rem.toFixed(2)}.`);
      return;
    }
    setActionError(null);
    try {
      const result = await recordSharedBillPayment(
        bill,
        val,
        payReceipt.trim() || undefined,
        new Date().toISOString().slice(0, 10),
        `Receipt issued by ${activeHospital?.hospitalName || 'Clinic'}`,
      );
      setPayingBillId(null);
      setPayAmt('');
      setPayReceipt('');
      setPayMsg(
        `Receipt ${result.receiptNumber} issued! Remaining balance for ${bill.patientName}: ${bill.currency} ${result.remainingAmount.toFixed(2)}.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to record payment.');
    }
  };

  const showingVerifyScreen = showRegisterForm || (hospitalsLoaded && !activeHospital);

  return (
    <div className="min-h-screen bg-[#030706] text-emerald-50 flex flex-col relative z-10">
      {/* Focused Clinic / Hospital Top Bar */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/20 bg-[#040b09]/95 backdrop-blur-xl px-4 lg:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl border border-cyan-400/40 bg-cyan-500/15 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-emerald-50 truncate">
              {activeHospital ? activeHospital.hospitalName : 'Hospital & Clinic Verification'}
            </p>
            <p className="text-[11px] text-cyan-300/80 truncate">
              {activeHospital
                ? `Verified ${activeHospital.facilityType} · Reg #${activeHospital.registrationNumber} · ${activeHospital.phone}`
                : 'Register & verify your clinic so patients can search and book appointments'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeHospital && (
            <button
              type="button"
              onClick={() => setShowRegisterForm((v) => !v)}
              className="rounded-xl border border-cyan-500/35 bg-cyan-950/35 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
            >
              {showRegisterForm ? 'Back to Clinic Desk' : '+ Add Clinic'}
            </button>
          )}
          <button
            type="button"
            onClick={onSwitchToPatientMode}
            className="rounded-xl border border-emerald-500/30 bg-black/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
          >
            Patient View
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/30 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 p-4 lg:p-6 max-w-6xl w-full mx-auto space-y-6">
        {verifyNotice && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
            {verifyNotice}
          </div>
        )}
        {actionError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            {actionError}
          </div>
        )}

        {/* Step A: Hospital Verification & Registration Gate */}
        {showingVerifyScreen ? (
          <form
            onSubmit={handleVerifyAndAddHospital}
            className="rounded-2xl border border-cyan-500/30 bg-[#07110e]/90 p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-emerald-50 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-cyan-400" />
                Verify & Register Your Hospital or Clinic
              </h2>
              <p className="text-xs text-emerald-200/80 leading-relaxed">
                We check every required credential below (official registration ID, lead doctor, phone number, address, and certificate/proof) before adding your hospital to Patient Appointment Search.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-emerald-200/85">Hospital / Clinic Official Name *</span>
                <input
                  type="text"
                  required
                  value={hospitalName}
                  onChange={(e) => setHospitalName(e.target.value)}
                  placeholder="e.g. Sri Sai Senior Care Clinic"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-emerald-200/85">Facility Type *</span>
                <select
                  value={facilityType}
                  onChange={(e) => setFacilityType(e.target.value as HospitalFacilityType)}
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-sm text-emerald-50"
                >
                  <option value="Clinic">Clinic</option>
                  <option value="Hospital">Hospital</option>
                  <option value="Multi-Specialty Clinic">Multi-Specialty Clinic</option>
                  <option value="Diagnostic Lab">Diagnostic Lab</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-emerald-200/85">Registration / Medical License Number *</span>
                <input
                  type="text"
                  required
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="e.g. TN-CLINIC-2025-8841"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50 font-mono-tabular"
                />
              </label>

              <label className="space-y-1">
                <span className="text-emerald-200/85">Medical Director / Lead Doctor Name *</span>
                <input
                  type="text"
                  required
                  value={directorName}
                  onChange={(e) => setDirectorName(e.target.value)}
                  placeholder="e.g. Dr. R. Subramanian"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                />
              </label>

              <label className="space-y-1">
                <span className="text-emerald-200/85">Reception / Appointment Phone Number *</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 44 2456 7890"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50 font-mono-tabular"
                />
              </label>

              <label className="space-y-1">
                <span className="text-emerald-200/85">City / Neighborhood *</span>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Chennai, Adyar"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                />
              </label>

              <label className="sm:col-span-2 space-y-1">
                <span className="text-emerald-200/85">Full Street Address *</span>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Building no, street, landmark..."
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                />
              </label>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-emerald-200/85">Services & Specialties Offered</p>
              <div className="flex flex-wrap gap-2">
                {SPECIALTY_CHIPS.map((spec) => {
                  const active = specialties.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => toggleSpecialty(spec)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        active
                          ? 'bg-cyan-400 text-slate-950 font-semibold'
                          : 'border border-emerald-500/25 bg-black/40 text-emerald-100'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {spec}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-emerald-500/15 text-xs">
              <div className="space-y-1.5">
                <span className="text-emerald-200/85 block">
                  Upload Clinic Registration Certificate or Letterhead (PDF / Image)
                </span>
                <label className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/35 bg-black/45 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {proofFile ? proofFile.name : 'Choose Verification File'}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <label className="space-y-1">
                <span className="text-emerald-200/85">
                  Or Describe License / Accreditation Authority *
                </span>
                <input
                  type="text"
                  value={proofNotes}
                  onChange={(e) => setProofNotes(e.target.value)}
                  placeholder="e.g. Registered under Clinical Establishments Act, Tamil Nadu"
                  className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50"
                />
              </label>
            </div>

            {verifyErrors.length > 0 && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/35 p-4 space-y-1 text-xs text-rose-200">
                <p className="font-semibold">Verification Check Needed Attention:</p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {verifyErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              type="submit"
              disabled={verifying}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4" />
              {verifying
                ? 'Checking Hospital Details...'
                : 'Verify Everything & Add to Patient Search'}
            </button>
          </form>
        ) : (
          <>
            {/* Clinic Focused Navigation: ONLY Requests, Upload Files, Payments, User History */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-[#07110e]/90 p-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'requests' as ClinicTab, label: `Appointment Requests (${requests.length})`, icon: CalendarCheck },
                    { id: 'upload' as ClinicTab, label: 'Upload Test Files', icon: Upload },
                    { id: 'payments' as ClinicTab, label: 'Payments & Bills', icon: Receipt },
                    { id: 'history' as ClinicTab, label: 'Selected User History', icon: History },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-cyan-400 text-slate-950'
                          : 'border border-emerald-500/20 bg-black/40 text-emerald-100 hover:bg-emerald-500/15'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Persistent Selected User Switcher */}
              <div className="flex items-center gap-2 text-xs">
                <UserCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-emerald-200/75">Selected Patient:</span>
                {knownPatients.length === 0 ? (
                  <span className="text-emerald-300/60">Waiting for first request</span>
                ) : (
                  <select
                    value={selectedPatient?.patientUid || ''}
                    onChange={(e) => {
                      const found = knownPatients.find((p) => p.patientUid === e.target.value);
                      if (found) setSelectedPatient(found);
                    }}
                    className="rounded-lg border border-emerald-500/30 bg-black/60 px-3 py-1.5 text-xs font-semibold text-emerald-50"
                  >
                    {knownPatients.map((p) => (
                      <option key={p.patientUid} value={p.patientUid}>
                        {p.patientName} ({p.patientId})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Selected Patient Quick Banner for Upload / Payments / History */}
            {activeTab !== 'requests' && selectedPatient && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-cyan-300/80">Working on Patient: </span>
                  <strong className="text-sm text-emerald-50">{selectedPatient.patientName}</strong>
                  <span className="ml-2 font-mono-tabular text-emerald-300/80">
                    ID: {selectedPatient.patientId}
                  </span>
                </div>
                {selectedPatient.patientPhone && (
                  <a
                    href={`tel:${selectedPatient.patientPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-3 py-1.5 font-semibold text-emerald-100"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    {selectedPatient.patientPhone}
                  </a>
                )}
              </div>
            )}

            {/* TAB 1: Appointment Requests */}
            {activeTab === 'requests' && (
              <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-emerald-100">
                    Incoming Patient Appointment Requests
                  </h3>
                  <p className="text-xs text-emerald-300/75">
                    Shows each patient&apos;s name, phone number, requested time, and Accept Request option. Accepting automatically selects that patient for file uploads and bills.
                  </p>
                </div>

                {requests.length === 0 ? (
                  <div className="rounded-xl border border-emerald-500/15 bg-black/35 p-8 text-center text-xs text-emerald-300/70">
                    No patient appointment requests received yet. Once a patient searches for &ldquo;{activeHospital?.hospitalName}&rdquo; and requests a visit, it will appear right here with their name, phone, and time.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {requests.map((req) => {
                      const isSelected = selectedPatient?.patientUid === req.patientUid;
                      return (
                        <div
                          key={req.id}
                          className={`rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                            isSelected
                              ? 'border-cyan-400/60 bg-cyan-950/20'
                              : 'border-emerald-500/20 bg-black/40'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-base font-bold text-emerald-50">
                                {req.patientName}
                              </p>
                              <span className="rounded-md bg-black/50 border border-emerald-500/25 px-2 py-0.5 text-[11px] font-mono-tabular text-emerald-200">
                                {req.patientId}
                              </span>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                  req.status === 'accepted'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : req.status === 'declined'
                                      ? 'bg-rose-500/20 text-rose-300'
                                      : req.status === 'completed'
                                        ? 'bg-cyan-500/20 text-cyan-200'
                                        : 'bg-amber-500/20 text-amber-200'
                                }`}
                              >
                                {req.status}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-4 text-xs text-emerald-200/85">
                              <span className="inline-flex items-center gap-1.5 font-mono-tabular text-emerald-100">
                                <Clock className="w-3.5 h-3.5 text-cyan-300" />
                                {req.requestedDate} · {req.requestedTime}
                              </span>
                              {req.patientPhone ? (
                                <a
                                  href={`tel:${req.patientPhone.replace(/[^\d+]/g, '')}`}
                                  className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline underline-offset-2 font-mono-tabular"
                                >
                                  <PhoneCall className="w-3.5 h-3.5" />
                                  {req.patientPhone}
                                </a>
                              ) : (
                                <span className="text-emerald-300/60">Phone not provided</span>
                              )}
                              <span>Doctor: {req.doctorName}</span>
                            </div>
                            {req.reason && (
                              <p className="text-xs text-emerald-100/80">Reason: {req.reason}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {req.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRequestAction(req, 'accepted')}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                  Accept Request
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRequestAction(req, 'declined')}
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/15 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Decline
                                </button>
                              </>
                            )}
                            {req.status === 'accepted' && (
                              <button
                                type="button"
                                onClick={() => handleRequestAction(req, 'completed')}
                                className="rounded-xl border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 cursor-pointer"
                              >
                                Mark Completed
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPatient({
                                  patientUid: req.patientUid,
                                  patientId: req.patientId,
                                  patientName: req.patientName,
                                  patientPhone: req.patientPhone || '',
                                });
                                setActiveTab('upload');
                              }}
                              className="rounded-xl border border-emerald-500/30 bg-black/50 px-3 py-2 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 cursor-pointer"
                            >
                              {isSelected ? 'Selected · Open Files' : 'Select User'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Upload Test Files for Selected User (Saved in Each Category) */}
            {activeTab === 'upload' && (
              <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-5">
                {!selectedPatient ? (
                  <p className="text-xs text-emerald-300/75 py-6 text-center">
                    Select a patient from Appointment Requests first so you can upload test files into their categorized folders.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-semibold text-emerald-100">
                          Upload Test File for {selectedPatient.patientName}
                        </h3>
                        <p className="text-xs text-emerald-300/75">
                          Choose or auto-detect the exact category so it saves straight into that folder in the patient&apos;s app.
                        </p>
                      </div>
                      <label className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/35 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {analyzingFile
                          ? 'Reading Test File...'
                          : repFile
                            ? repFile.name
                            : 'Select PDF / Image File'}
                        <input
                          type="file"
                          accept=".pdf,image/*,.txt"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleAnalyzePatientFile(f);
                          }}
                        />
                      </label>
                    </div>

                    {uploadMsg && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
                        {uploadMsg}
                      </div>
                    )}

                    <form onSubmit={handleSendReportToPatient} className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <label className="space-y-1">
                          <span className="text-emerald-200/85">Report Title *</span>
                          <input
                            type="text"
                            required
                            value={repTitle}
                            onChange={(e) => setRepTitle(e.target.value)}
                            placeholder="e.g. Haemoglobin & CBC Report"
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-emerald-200/85">Save Into Patient Category *</span>
                          <select
                            value={repCategory}
                            onChange={(e) => setRepCategory(e.target.value as ReportCategory)}
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-sm text-emerald-50"
                          >
                            {REPORT_CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1">
                          <span className="text-emerald-200/85">Test Date *</span>
                          <input
                            type="date"
                            required
                            value={repDate}
                            onChange={(e) => setRepDate(e.target.value)}
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-emerald-200/85">Test Summary & Key Values *</span>
                        <textarea
                          rows={4}
                          required
                          value={repSummary}
                          onChange={(e) => setRepSummary(e.target.value)}
                          placeholder="Upload a file above to auto-fill, or enter key test findings here..."
                          className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-sm text-emerald-50"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={uploadingReport || analyzingFile}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
                      >
                        <FileText className="w-4 h-4" />
                        {uploadingReport
                          ? 'Sending to Patient Folder...'
                          : `Save to ${selectedPatient.patientName}'s "${repCategory}"`}
                      </button>
                    </form>

                    {selectedPatientReports.length > 0 && (
                      <div className="pt-4 border-t border-emerald-500/15 space-y-2">
                        <h4 className="text-xs font-semibold text-emerald-200">
                          Files Sent to {selectedPatient.patientName} ({selectedPatientReports.length})
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {selectedPatientReports.map((r) => (
                            <div
                              key={r.id}
                              className="rounded-lg border border-emerald-500/20 bg-black/35 p-3 text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-emerald-50">{r.title}</span>
                                <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] text-cyan-200">
                                  {r.category}
                                </span>
                              </div>
                              <p className="text-[11px] text-emerald-300/70">{r.reportDate}</p>
                              <p className="text-emerald-100/80 line-clamp-2">{r.extractedSummary}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 3: Payments & Bills for Selected User */}
            {activeTab === 'payments' && (
              <div className="space-y-5">
                {!selectedPatient ? (
                  <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-8 text-center text-xs text-emerald-300/75">
                    Select a patient from Appointment Requests first to view their payments and send bills or receipts.
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4">
                        <p className="text-xs text-emerald-300/70">Total Billed to {selectedPatient.patientName}</p>
                        <p className="text-2xl font-bold font-mono-tabular text-emerald-50 mt-1">
                          {selectedBillingSummary.total.toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-4">
                        <p className="text-xs text-emerald-300/70">Total Paid</p>
                        <p className="text-2xl font-bold font-mono-tabular text-emerald-300 mt-1">
                          {selectedBillingSummary.paid.toFixed(2)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-500/30 bg-[#07110e]/85 p-4">
                        <p className="text-xs text-amber-200/85">Remaining Balance Due</p>
                        <p className="text-2xl font-bold font-mono-tabular text-amber-300 mt-1">
                          {selectedBillingSummary.remaining.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    {payMsg && (
                      <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
                        {payMsg}
                      </div>
                    )}

                    <form
                      onSubmit={handleSendBillToPatient}
                      className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4 text-xs"
                    >
                      <h3 className="text-sm font-semibold text-emerald-100">
                        Send New Bill to {selectedPatient.patientName}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
                        <label className="sm:col-span-2 space-y-1">
                          <span className="text-emerald-200/80">Service / Test *</span>
                          <input
                            type="text"
                            required
                            value={billService}
                            onChange={(e) => setBillService(e.target.value)}
                            placeholder="e.g. Doctor Visit & Blood Panel"
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-emerald-200/80">Currency</span>
                          <select
                            value={billCurrency}
                            onChange={(e) => setBillCurrency(e.target.value)}
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/60 px-3 py-2 text-xs text-emerald-50"
                          >
                            <option value="INR">INR</option>
                            <option value="USD">USD</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-emerald-200/80">Total Amount *</span>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            value={billAmount}
                            onChange={(e) => setBillAmount(e.target.value)}
                            placeholder="1200"
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-emerald-200/80">Paid Today</span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={billPaidInit}
                            onChange={(e) => setBillPaidInit(e.target.value)}
                            placeholder="0"
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-emerald-200/80">Date *</span>
                          <input
                            type="date"
                            required
                            value={billDate}
                            onChange={(e) => setBillDate(e.target.value)}
                            className="w-full rounded-lg border border-emerald-500/25 bg-black/45 px-3 py-2 text-xs text-emerald-50"
                          />
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={savingBill}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        {savingBill ? 'Sending Bill...' : 'Send Bill to Patient'}
                      </button>
                    </form>

                    <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-emerald-100">
                        Bills & Payment Deductions for {selectedPatient.patientName}
                      </h3>
                      {selectedPatientBills.length === 0 ? (
                        <p className="text-xs text-emerald-300/65">No bills sent for this patient yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {selectedPatientBills.map((b) => {
                            const paid = getBillPaid(b);
                            const remaining = getBillRemaining(b);
                            const isPaying = payingBillId === b.id;
                            return (
                              <div
                                key={b.id}
                                className="rounded-xl border border-emerald-500/20 bg-black/40 p-4 space-y-2.5 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="font-semibold text-emerald-50 text-sm">
                                      {b.serviceDescription}
                                    </p>
                                    <p className="text-emerald-300/70">
                                      Date: {b.billDate} {b.receiptNumber ? `· Receipt: ${b.receiptNumber}` : ''}
                                    </p>
                                  </div>
                                  <div className="text-right font-mono-tabular">
                                    <p className="text-emerald-200">
                                      Total {b.currency} {b.amount.toFixed(2)} · Paid {b.currency} {paid.toFixed(2)}
                                    </p>
                                    <p className={`text-sm font-bold ${remaining > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                                      Remaining: {b.currency} {remaining.toFixed(2)}
                                    </p>
                                  </div>
                                </div>

                                {b.paymentNotes && (
                                  <pre className="rounded-lg bg-black/50 border border-emerald-500/15 p-2.5 text-[11px] font-mono-tabular text-emerald-200/80 whitespace-pre-wrap">
                                    {b.paymentNotes}
                                  </pre>
                                )}

                                {remaining > 0 && !isPaying && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayingBillId(b.id);
                                      setPayAmt(String(remaining));
                                      setPayReceipt(`RCP-${Date.now().toString().slice(-6)}`);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    Record Payment & Issue Receipt
                                  </button>
                                )}

                                {isPaying && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <input
                                      type="number"
                                      step="0.01"
                                      max={remaining}
                                      value={payAmt}
                                      onChange={(e) => setPayAmt(e.target.value)}
                                      placeholder="Paid amount"
                                      className="rounded-lg border border-emerald-500/30 bg-black/60 px-3 py-1.5 text-xs text-emerald-50 font-mono-tabular w-32"
                                    />
                                    <input
                                      type="text"
                                      value={payReceipt}
                                      onChange={(e) => setPayReceipt(e.target.value)}
                                      placeholder="Receipt #"
                                      className="rounded-lg border border-emerald-500/30 bg-black/60 px-3 py-1.5 text-xs text-emerald-50 font-mono-tabular w-36"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleClinicRecordPayment(b)}
                                      className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-emerald-950 cursor-pointer"
                                    >
                                      Confirm & Deduct
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPayingBillId(null)}
                                      className="rounded-lg border border-emerald-500/25 px-3 py-1.5 text-xs text-emerald-200 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 4: Selected User History */}
            {activeTab === 'history' && (
              <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-5">
                {!selectedPatient ? (
                  <p className="text-xs text-emerald-300/75 py-6 text-center">
                    Select a patient from Appointment Requests to view their full history.
                  </p>
                ) : (
                  <>
                    <h3 className="text-base font-semibold text-emerald-100">
                      Complete Clinic History — {selectedPatient.patientName} ({selectedPatient.patientId})
                    </h3>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                      <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-2.5">
                        <h4 className="font-semibold text-cyan-300">
                          Visits & Requests ({selectedPatientRequests.length})
                        </h4>
                        {selectedPatientRequests.length === 0 ? (
                          <p className="text-emerald-300/60">No visits recorded.</p>
                        ) : (
                          selectedPatientRequests.map((r) => (
                            <div key={r.id} className="rounded-lg border border-emerald-500/15 bg-black/40 p-2.5 space-y-0.5">
                              <p className="font-semibold text-emerald-50">
                                {r.requestedDate} · {r.requestedTime}
                              </p>
                              <p className="text-emerald-300/75">
                                {r.doctorName} · <span className="capitalize">{r.status}</span>
                              </p>
                              {r.reason && <p className="text-emerald-200/70">{r.reason}</p>}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-2.5">
                        <h4 className="font-semibold text-cyan-300">
                          Uploaded Test Files ({selectedPatientReports.length})
                        </h4>
                        {selectedPatientReports.length === 0 ? (
                          <p className="text-emerald-300/60">No test files uploaded yet.</p>
                        ) : (
                          selectedPatientReports.map((rep) => (
                            <div key={rep.id} className="rounded-lg border border-emerald-500/15 bg-black/40 p-2.5 space-y-0.5">
                              <p className="font-semibold text-emerald-50">{rep.title}</p>
                              <p className="text-cyan-300/80">
                                {rep.category} · {rep.reportDate}
                              </p>
                              <p className="text-emerald-200/75 line-clamp-2">{rep.extractedSummary}</p>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="rounded-xl border border-emerald-500/20 bg-black/35 p-4 space-y-2.5">
                        <h4 className="font-semibold text-cyan-300">
                          Bills & Receipts ({selectedPatientBills.length})
                        </h4>
                        {selectedPatientBills.length === 0 ? (
                          <p className="text-emerald-300/60">No bills yet.</p>
                        ) : (
                          selectedPatientBills.map((b) => (
                            <div key={b.id} className="rounded-lg border border-emerald-500/15 bg-black/40 p-2.5 space-y-0.5">
                              <p className="font-semibold text-emerald-50">{b.serviceDescription}</p>
                              <p className="font-mono-tabular text-emerald-300/80">
                                Total {b.currency} {b.amount.toFixed(2)} · Left {b.currency} {getBillRemaining(b).toFixed(2)}
                              </p>
                              {b.receiptNumber && (
                                <p className="text-[11px] text-emerald-200/70">Receipt: {b.receiptNumber}</p>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
