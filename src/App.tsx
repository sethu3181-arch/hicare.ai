import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Activity,
  Apple,
  Bell,
  BellRing,
  Bot,
  Building2,
  CalendarClock,
  Check,
  FileText,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  User as UserIcon,
  VolumeX,
  Watch,
  X,
} from 'lucide-react';
import { auth, db, ensureFirestoreOnline, handleFirestoreError, OperationType } from './lib/firebase';
import { apiRequest } from './lib/api';
import { playReminderChime } from './lib/healthRanges';
import { useLanguage } from './lib/LanguageContext';
import { SUPPORTED_LANGUAGES, type LanguageCode } from './lib/i18n';
import {
  ensurePatientProfile,
  getBillPaid,
  getBillRemaining,
  logMedicationEvent,
  markNotificationRead,
  recordBillPayment,
  recordSharedBillPayment,
  saveBillRecord,
  subscribeHospitalRequestsForPatient,
  subscribeSharedBillsForPatient,
  subscribeSharedReportsForPatient,
  subscribeSubcollection,
  subscribeVerifiedHospitals,
} from './services/firestoreService';
import type {
  AiThreadMessage,
  AppointmentRecord,
  AuditLog,
  BillRecord,
  HealthMeasurement,
  HospitalAppointmentRequest,
  HospitalDirectoryRecord,
  MedicalReport,
  MedicationLog,
  MedicineSchedule,
  NavSection,
  NotificationItem,
  NutritionPlan,
  PatientProfile,
  PortalMode,
  PrescriptionRecord,
  RecurringSchedule,
  SharedClinicalReport,
  SharedHospitalBill,
  SmartwatchConnection,
} from './types/health';
import { MatrixBackground } from './components/MatrixBackground';
import { VoiceMicButton } from './components/VoiceMicButton';
import { AuthGate } from './views/AuthGate';
import { ClinicPortalView } from './views/ClinicPortalView';
import { DashboardView } from './views/DashboardView';
import { ProfileView } from './views/ProfileView';
import { SmartwatchView } from './views/SmartwatchView';
import { AiAgentView } from './views/AiAgentView';
import { ReportsView } from './views/ReportsView';
import { NutritionView } from './views/NutritionView';
import { AppointmentsView } from './views/AppointmentsView';
import { MedicinesView } from './views/MedicinesView';
import { BillsView } from './views/BillsView';
import { HospitalSendPortal } from './views/HospitalSendPortal';
import { EmergencyView } from './views/EmergencyView';
import { HistoryView } from './views/HistoryView';
import { SettingsView } from './views/SettingsView';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface ActiveReminder {
  medicine: MedicineSchedule;
  scheduledFor: string;
  soundPlaying: boolean;
  missedEscalated: boolean;
}

export default function App() {
  const hospitalSendToken = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('hospitalSend');
  }, []);

  const { t, lang, setLang } = useLanguage();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [portalMode, setPortalMode] = useState<PortalMode>(() => {
    if (typeof window === 'undefined') return 'patient';
    return window.localStorage.getItem('healthcare_portal_mode') === 'clinic' ? 'clinic' : 'patient';
  });
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [retryProfileKey, setRetryProfileKey] = useState(0);
  const [retryingConnection, setRetryingConnection] = useState(false);

  const handlePortalModeChange = useCallback((mode: PortalMode) => {
    setPortalMode(mode);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('healthcare_portal_mode', mode);
    }
  }, []);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [aiProcessing, setAiProcessing] = useState(false);

  const navItems = useMemo(
    () => [
      { id: 'dashboard' as NavSection, label: t.navDashboard, icon: LayoutDashboard },
      { id: 'profile' as NavSection, label: t.navProfile, icon: UserIcon },
      { id: 'smartwatch' as NavSection, label: t.navSmartwatch, icon: Watch },
      { id: 'agent' as NavSection, label: t.navAgent, icon: Bot },
      { id: 'reports' as NavSection, label: t.navReports, icon: FileText },
      { id: 'nutrition' as NavSection, label: t.navNutrition, icon: Apple },
      { id: 'appointments' as NavSection, label: t.navAppointments, icon: CalendarClock },
      { id: 'medicines' as NavSection, label: t.navMedicines, icon: Pill },
      { id: 'bills' as NavSection, label: t.navBills, icon: Receipt },
      { id: 'emergency' as NavSection, label: t.navEmergency, icon: ShieldAlert },
      { id: 'history' as NavSection, label: t.navHistory, icon: History },
      { id: 'settings' as NavSection, label: t.navSettings, icon: Settings },
    ],
    [t],
  );

  // Patient clinical records state
  const [connections, setConnections] = useState<SmartwatchConnection[]>([]);
  const [measurements, setMeasurements] = useState<HealthMeasurement[]>([]);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineSchedule[]>([]);
  const [medicationLogs, setMedicationLogs] = useState<MedicationLog[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [recurringSchedules, setRecurringSchedules] = useState<RecurringSchedule[]>([]);
  const [nutritionPlans, setNutritionPlans] = useState<NutritionPlan[]>([]);
  const [bills, setBills] = useState<BillRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [aiThreads, setAiThreads] = useState<AiThreadMessage[]>([]);

  // Shared Clinic -> Patient real-time directory, requests, categorized reports, and bills
  const [verifiedHospitals, setVerifiedHospitals] = useState<HospitalDirectoryRecord[]>([]);
  const [hospitalRequests, setHospitalRequests] = useState<HospitalAppointmentRequest[]>([]);
  const [sharedReports, setSharedReports] = useState<SharedClinicalReport[]>([]);
  const [sharedBills, setSharedBills] = useState<SharedHospitalBill[]>([]);

  // Active medicine audible reminder overlay state
  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);
  const firedReminderKeysRef = useRef<Set<string>>(new Set());
  const soundIntervalRef = useRef<number | null>(null);
  const missedTimeoutRef = useRef<number | null>(null);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setConnections([]);
        setMeasurements([]);
        setReports([]);
        setPrescriptions([]);
        setMedicines([]);
        setMedicationLogs([]);
        setAppointments([]);
        setRecurringSchedules([]);
        setNutritionPlans([]);
        setBills([]);
        setNotifications([]);
        setAuditLogs([]);
        setAiThreads([]);
        setVerifiedHospitals([]);
        setHospitalRequests([]);
        setSharedReports([]);
        setSharedBills([]);
      }
    });
    return unsub;
  }, []);

  // Ensure patient profile exists & subscribe to live Firestore profile + subcollections (patient mode only)
  useEffect(() => {
    if (!user || portalMode !== 'patient') return;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const bootstrap = async () => {
      setProfileError(null);
      try {
        const initialProfile = await ensurePatientProfile(
          user.uid,
          user.email ?? '',
          user.displayName ?? '',
        );
        if (cancelled) return;
        setProfile(initialProfile);

        // Live profile doc listener
        unsubs.push(
          onSnapshot(
            doc(db, 'patients', user.uid),
            (snap) => {
              if (snap.exists()) {
                setProfile(snap.data() as PatientProfile);
              }
            },
            (err) => handleFirestoreError(err, OperationType.GET, `patients/${user.uid}`),
          ),
        );

        // Bounded subcollection listeners
        unsubs.push(subscribeSubcollection<SmartwatchConnection>(user.uid, 'smartwatchConnections', 25, setConnections));
        unsubs.push(subscribeSubcollection<HealthMeasurement>(user.uid, 'healthMeasurements', 60, setMeasurements, 'recordedAt'));
        unsubs.push(subscribeSubcollection<MedicalReport>(user.uid, 'medicalReports', 45, setReports));
        unsubs.push(subscribeSubcollection<PrescriptionRecord>(user.uid, 'prescriptions', 45, setPrescriptions));
        unsubs.push(subscribeSubcollection<MedicineSchedule>(user.uid, 'medicines', 40, setMedicines));
        unsubs.push(subscribeSubcollection<MedicationLog>(user.uid, 'medicationLogs', 50, setMedicationLogs));
        unsubs.push(subscribeSubcollection<AppointmentRecord>(user.uid, 'appointments', 40, setAppointments));
        unsubs.push(subscribeSubcollection<RecurringSchedule>(user.uid, 'recurringSchedules', 25, setRecurringSchedules));
        unsubs.push(subscribeSubcollection<NutritionPlan>(user.uid, 'nutritionPlans', 30, setNutritionPlans));
        unsubs.push(subscribeSubcollection<BillRecord>(user.uid, 'bills', 40, setBills));
        unsubs.push(subscribeSubcollection<NotificationItem>(user.uid, 'notifications', 40, setNotifications));
        unsubs.push(subscribeSubcollection<AuditLog>(user.uid, 'auditLogs', 40, setAuditLogs));
        unsubs.push(subscribeSubcollection<AiThreadMessage>(user.uid, 'aiThreads', 50, setAiThreads));

        // Shared hospital directory + patient-clinic streams
        unsubs.push(subscribeVerifiedHospitals(setVerifiedHospitals));
        unsubs.push(subscribeHospitalRequestsForPatient(user.uid, setHospitalRequests));
        unsubs.push(subscribeSharedReportsForPatient(user.uid, setSharedReports));
        unsubs.push(subscribeSharedBillsForPatient(user.uid, setSharedBills));
      } catch (err) {
        if (!cancelled) {
          setProfileError(err instanceof Error ? err.message : 'Unable to initialize patient workspace.');
        }
      }
    };

    void bootstrap();
    return () => {
      cancelled = true;
      unsubs.forEach((fn) => fn());
    };
  }, [user, portalMode, retryProfileKey]);

  const handleRetryConnection = useCallback(async () => {
    setRetryingConnection(true);
    setProfileError(null);
    try {
      await ensureFirestoreOnline();
    } finally {
      setRetryingConnection(false);
      setRetryProfileKey((k) => k + 1);
    }
  }, []);

  // Merge patient-uploaded reports and clinic-shared categorized reports cleanly
  const allReports = useMemo<MedicalReport[]>(() => {
    const fromClinics: MedicalReport[] = sharedReports.map((r) => ({
      id: r.id,
      uid: r.patientUid,
      patientId: r.patientId,
      title: r.title,
      category: r.category,
      reportDate: r.reportDate,
      labName: r.labName || `${r.hospitalName} (Sent by Clinic)`,
      fileName: r.fileName,
      mimeType: r.mimeType,
      extractedSummary: r.extractedSummary,
      keyValues: r.keyValues,
      aiExplanation: r.aiExplanation,
      followUpSuggestion: r.followUpSuggestion,
      createdAt: r.createdAt,
    }));
    const merged = [...reports, ...fromClinics];
    merged.sort((a, b) => (b.reportDate || '').localeCompare(a.reportDate || ''));
    return merged;
  }, [reports, sharedReports]);

  // Merge patient bills and clinic-sent bills cleanly
  const sharedBillMap = useMemo(() => {
    const map = new Map<string, SharedHospitalBill>();
    sharedBills.forEach((b) => map.set(b.id, b));
    return map;
  }, [sharedBills]);

  const sharedBillIds = useMemo(() => new Set<string>(sharedBills.map((b) => b.id)), [sharedBills]);

  const allBills = useMemo<BillRecord[]>(() => {
    const fromClinics: BillRecord[] = sharedBills.map((b) => ({
      id: b.id,
      uid: b.patientUid,
      hospitalName: b.hospitalName,
      serviceDescription: b.serviceDescription,
      billDate: b.billDate,
      amount: b.amount,
      amountPaid: b.amountPaid,
      currency: b.currency,
      paymentStatus: b.paymentStatus,
      receiptNumber: b.receiptNumber,
      lastPaymentAmount: b.lastPaymentAmount,
      lastPaymentDate: b.lastPaymentDate,
      paymentNotes: b.paymentNotes,
      sentByHospital: true,
      hospitalBillRef: b.hospitalBillRef,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    }));
    const merged = [...fromClinics, ...bills];
    merged.sort((a, b) => (b.billDate || '').localeCompare(a.billDate || ''));
    return merged;
  }, [sharedBills, bills]);

  const handlePaySharedBill = useCallback(
    async (
      billId: string,
      paymentAmount: number,
      receiptNumber?: string,
      paymentDate?: string,
      sourceNote?: string,
    ) => {
      const target = sharedBillMap.get(billId);
      if (!target) {
        throw new Error('Shared hospital bill record was not found.');
      }
      const res = await recordSharedBillPayment(
        target,
        paymentAmount,
        receiptNumber,
        paymentDate,
        sourceNote,
      );
      return {
        receiptNumber: res.receiptNumber,
        remainingAmount: res.remainingAmount,
      };
    },
    [sharedBillMap],
  );

  const stopReminderTimers = useCallback(() => {
    if (soundIntervalRef.current !== null) {
      window.clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
    if (missedTimeoutRef.current !== null) {
      window.clearTimeout(missedTimeoutRef.current);
      missedTimeoutRef.current = null;
    }
  }, []);

  const triggerReminder = useCallback(
    (med: MedicineSchedule, scheduledFor: string) => {
      if (!profile) return;
      stopReminderTimers();
      playReminderChime();

      setActiveReminder({
        medicine: med,
        scheduledFor,
        soundPlaying: true,
        missedEscalated: false,
      });

      soundIntervalRef.current = window.setInterval(() => {
        playReminderChime();
      }, 6000);

      // 5-minute unacknowledged escalation -> log as missed & create notification
      missedTimeoutRef.current = window.setTimeout(() => {
        if (soundIntervalRef.current !== null) {
          window.clearInterval(soundIntervalRef.current);
          soundIntervalRef.current = null;
        }
        setActiveReminder((prev) =>
          prev
            ? { ...prev, soundPlaying: false, missedEscalated: true }
            : null,
        );
        void logMedicationEvent(profile.uid, {
          medicineId: med.id,
          medicineName: med.medicineName,
          scheduledFor,
          status: 'missed',
          notes: 'Unacknowledged for 5 minutes; automatically logged as missed.',
        });
      }, 5 * 60 * 1000);
    },
    [profile, stopReminderTimers],
  );

  // Schedule checker every 15 seconds for active enabled medicine schedules
  useEffect(() => {
    if (!profile || medicines.length === 0) return;

    const checkSchedule = () => {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      const currentDate = `${yyyy}-${mm}-${dd}`;
      const currentTime = `${hh}:${min}`;

      for (const med of medicines) {
        if (!med.reminderEnabled || med.prescriptionStatus !== 'active') continue;
        if (med.scheduledTime !== currentTime) continue;
        if (med.startDate && currentDate < med.startDate) continue;
        if (med.endDate && currentDate > med.endDate) continue;

        const key = `${med.id}_${currentDate}_${currentTime}`;
        if (!firedReminderKeysRef.current.has(key)) {
          firedReminderKeysRef.current.add(key);
          triggerReminder(med, `${currentDate} ${currentTime}`);
          break;
        }
      }
    };

    checkSchedule();
    const timer = window.setInterval(checkSchedule, 15000);
    return () => window.clearInterval(timer);
  }, [profile, medicines, triggerReminder]);

  // Cleanup audio timers on unmount
  useEffect(() => {
    return () => stopReminderTimers();
  }, [stopReminderTimers]);

  const handleStopAlarmOnly = () => {
    if (soundIntervalRef.current !== null) {
      window.clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
    setActiveReminder((prev) => (prev ? { ...prev, soundPlaying: false } : null));
  };

  const handleAcknowledgeReminder = async (status: 'consumed' | 'not_consumed') => {
    if (!profile || !activeReminder) return;
    stopReminderTimers();
    const snapshot = activeReminder;
    setActiveReminder(null);
    await logMedicationEvent(profile.uid, {
      medicineId: snapshot.medicine.id,
      medicineName: snapshot.medicine.medicineName,
      scheduledFor: snapshot.scheduledFor,
      status,
      notes: status === 'consumed' ? 'Confirmed via audible reminder modal' : 'Marked not consumed by patient',
    });
  };

  // Global search matches across clinical sections
  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; label: string; sub: string; route: NavSection }> = [];

    allReports.forEach((r) => {
      if (r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q) || (r.labName ?? '').toLowerCase().includes(q)) {
        results.push({ id: `rep-${r.id}`, label: r.title, sub: `${r.category} · ${r.reportDate}`, route: 'reports' });
      }
    });
    medicines.forEach((m) => {
      if (m.medicineName.toLowerCase().includes(q) || m.dosage.toLowerCase().includes(q)) {
        results.push({ id: `med-${m.id}`, label: m.medicineName, sub: `Medicine · ${m.dosage} at ${m.scheduledTime}`, route: 'medicines' });
      }
    });
    prescriptions.forEach((p) => {
      if (p.medicineName.toLowerCase().includes(q) || (p.prescribedFor ?? '').toLowerCase().includes(q)) {
        results.push({ id: `rx-${p.id}`, label: `${p.medicineName} (${p.prescriptionStatus})`, sub: p.prescribedFor || p.dosage, route: 'medicines' });
      }
    });
    appointments.forEach((a) => {
      if (a.doctorName.toLowerCase().includes(q) || (a.specialty ?? '').toLowerCase().includes(q) || (a.clinicName ?? '').toLowerCase().includes(q)) {
        results.push({ id: `appt-${a.id}`, label: a.doctorName, sub: `Appointment · ${a.appointmentDate}`, route: 'appointments' });
      }
    });
    allBills.forEach((b) => {
      if (b.hospitalName.toLowerCase().includes(q) || b.serviceDescription.toLowerCase().includes(q)) {
        results.push({
          id: `bill-${b.id}`,
          label: b.hospitalName,
          sub: `Remaining ${b.currency} ${getBillRemaining(b).toFixed(2)} of ${b.amount.toFixed(2)}`,
          route: 'bills',
        });
      }
    });
    nutritionPlans.forEach((n) => {
      if (n.nutrientName.toLowerCase().includes(q) || n.recommendedFoods.some((f) => f.toLowerCase().includes(q))) {
        results.push({ id: `nut-${n.id}`, label: `Nutrition: ${n.nutrientName}`, sub: n.status, route: 'nutrition' });
      }
    });
    return results.slice(0, 8);
  }, [globalSearch, allReports, medicines, prescriptions, appointments, allBills, nutritionPlans]);

  // Sync open unpaid bills to hospital portal summary & ingest incoming hospital dispatches
  useEffect(() => {
    if (!profile) return;
    const openBills = bills
      .filter((b) => getBillRemaining(b) > 0)
      .slice(0, 30)
      .map((b) => ({
        billId: b.id,
        hospitalBillRef: b.hospitalBillRef,
        hospitalName: b.hospitalName,
        serviceDescription: b.serviceDescription,
        billDate: b.billDate,
        amount: b.amount,
        amountPaid: getBillPaid(b),
        remainingAmount: getBillRemaining(b),
        currency: b.currency,
      }));
    void apiRequest('/api/bills/sync-open-summary', { body: { openBills } }).catch(() => {});
  }, [profile, bills]);

  const claimingInboxRef = useRef(false);
  const checkHospitalInbox = useCallback(async (): Promise<number> => {
    if (!profile || claimingInboxRef.current) return 0;
    claimingInboxRef.current = true;
    try {
      const res = await apiRequest<{
        items: Array<{
          id: string;
          kind: 'bill' | 'receipt';
          hospitalName: string;
          serviceDescription: string;
          billDate: string;
          amount: number;
          paidAmount: number;
          receiptNumber?: string;
          hospitalBillRef?: string;
          targetBillId?: string;
          currency: string;
        }>;
      }>('/api/bills/hospital-inbox', { method: 'GET' });

      const items = res.items ?? [];
      if (items.length === 0) return 0;

      const ackIds: string[] = [];
      for (const item of items) {
        if (item.kind === 'bill') {
          await saveBillRecord(profile.uid, {
            hospitalName: item.hospitalName,
            serviceDescription: item.serviceDescription,
            billDate: item.billDate,
            amount: item.amount,
            amountPaid: item.paidAmount,
            currency: item.currency || 'USD',
            paymentStatus:
              item.paidAmount >= item.amount ? 'paid' : item.paidAmount > 0 ? 'partial' : 'pending',
            receiptNumber: item.receiptNumber,
            hospitalBillRef: item.hospitalBillRef,
            sentByHospital: true,
          });
          ackIds.push(item.id);
        } else if (item.kind === 'receipt') {
          const matched = bills.find(
            (b) =>
              getBillRemaining(b) > 0 &&
              ((item.targetBillId && b.id === item.targetBillId) ||
                (item.hospitalBillRef &&
                  b.hospitalBillRef?.toLowerCase() === item.hospitalBillRef.toLowerCase()) ||
                b.hospitalName.toLowerCase() === item.hospitalName.toLowerCase()),
          );
          if (matched) {
            await recordBillPayment(
              profile.uid,
              matched,
              item.paidAmount,
              item.receiptNumber,
              item.billDate,
              'Sent by hospital',
            );
          } else {
            await saveBillRecord(profile.uid, {
              hospitalName: item.hospitalName,
              serviceDescription: `${item.serviceDescription} (Receipt)`,
              billDate: item.billDate,
              amount: item.paidAmount,
              amountPaid: item.paidAmount,
              currency: item.currency || 'USD',
              paymentStatus: 'paid',
              receiptNumber: item.receiptNumber,
              hospitalBillRef: item.hospitalBillRef,
              sentByHospital: true,
            });
          }
          ackIds.push(item.id);
        }
      }

      if (ackIds.length > 0) {
        await apiRequest('/api/bills/hospital-inbox/ack', { body: { ids: ackIds } });
      }
      return ackIds.length;
    } finally {
      claimingInboxRef.current = false;
    }
  }, [profile, bills]);

  useEffect(() => {
    if (!profile) return;
    void checkHospitalInbox().catch(() => {});
    const timer = window.setInterval(() => {
      void checkHospitalInbox().catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, [profile, checkHospitalInbox]);

  const unreadNotifs = useMemo(() => notifications.filter((n) => !n.read), [notifications]);

  const latestAiInsight = useMemo(() => {
    if (allReports[0]?.aiExplanation) {
      return allReports[0].aiExplanation;
    }
    if (nutritionPlans[0]?.aiExplanation) {
      return `${nutritionPlans[0].nutrientName}: ${nutritionPlans[0].aiExplanation}`;
    }
    if (measurements[0]) {
      const m = measurements[0];
      return `${m.metricType.replace(/_/g, ' ')}: ${m.value} ${m.unit} (${m.source}). ${m.rangeNote ?? ''}`;
    }
    return t.defaultInsightMsg;
  }, [allReports, nutritionPlans, measurements, t.defaultInsightMsg]);

  const handleMarkAllRead = async () => {
    if (!profile) return;
    await Promise.all(unreadNotifs.map((n) => markNotificationRead(profile.uid, n.id)));
  };

  if (hospitalSendToken) {
    return <HospitalSendPortal token={hospitalSendToken} />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#030706] text-emerald-100 flex items-center justify-center relative">
        <MatrixBackground />
        <div className="relative z-10 text-center space-y-2">
          <Activity className="w-8 h-8 text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-emerald-200">Initializing HealthCare AI Command Centre...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#030706] text-emerald-50 relative">
        <MatrixBackground />
        <AuthGate portalMode={portalMode} onPortalModeChange={handlePortalModeChange} />
      </div>
    );
  }

  if (portalMode === 'clinic') {
    return (
      <div className="min-h-screen bg-[#030706] text-emerald-50 relative">
        <MatrixBackground />
        <ClinicPortalView
          user={user}
          onSwitchToPatientMode={() => handlePortalModeChange('patient')}
        />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-[#030706] text-emerald-100 flex items-center justify-center relative p-6">
        <MatrixBackground />
        <div className="relative z-10 max-w-md w-full rounded-2xl border border-emerald-500/25 bg-[#07110e]/90 p-6 text-center space-y-4">
          <Activity className="w-7 h-7 text-emerald-400 mx-auto" />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-emerald-50">
              {profileError ? 'Connection Interrupted' : 'Loading Patient Vault'}
            </h2>
            <p className="text-xs text-emerald-200/75 leading-relaxed">
              {profileError ?? 'Connecting your Patient ID, wearable metrics, and clinical folders...'}
            </p>
          </div>
          {profileError && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={retryingConnection}
                onClick={handleRetryConnection}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${retryingConnection ? 'animate-spin' : ''}`} />
                {retryingConnection ? 'Reconnecting...' : 'Retry Connection'}
              </button>
              <button
                type="button"
                onClick={() => handlePortalModeChange('clinic')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/25 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5" />
                Hospital / Clinic Login
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-black/40 px-3.5 py-2 text-xs text-emerald-200 hover:bg-black/60 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const navigateTo = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setSearchFocused(false);
  };

  return (
    <div className="min-h-screen bg-[#030706] text-emerald-50 relative flex flex-col">
      <MatrixBackground />

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/20 bg-[#040b09]/90 backdrop-blur-xl">
        <div className="px-4 lg:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Mobile Menu + Logo + Personalized Welcome */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-emerald-500/25 text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
              aria-label="Toggle Navigation"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
            >
              <div className="w-9 h-9 rounded-xl border border-emerald-400/40 bg-emerald-500/15 flex items-center justify-center shadow-[0_0_18px_rgba(16,185,129,0.22)]">
                <Activity className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-bold tracking-tight text-emerald-50 leading-none">
                  HealthCare AI
                </p>
                <p className="text-[11px] font-mono-tabular text-emerald-300/70 mt-1 leading-none">
                  {profile.patientId}
                </p>
              </div>
            </button>

            <div className="hidden xl:block pl-4 ml-2 border-l border-emerald-500/20 truncate">
              <p className="text-sm font-medium text-emerald-100 truncate">
                {t.welcome}, {profile.fullName}
              </p>
              <p className="text-xs text-emerald-300/65 truncate">
                {t.appTagline}
              </p>
            </div>
          </div>

          {/* Center: Global Search + Voice Mic */}
          <div className="relative flex-1 max-w-md hidden md:flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-emerald-400/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 220)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-xl border border-emerald-500/25 bg-black/45 pl-9 pr-3 py-2 text-xs text-emerald-50 placeholder:text-emerald-300/45 focus:outline-none focus:border-emerald-400/60"
              />
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-emerald-500/30 bg-[#06110d] shadow-2xl overflow-hidden z-50">
                  {searchResults.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-emerald-300/70">{t.noSearchMatches}</p>
                  ) : (
                    searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onMouseDown={() => {
                          setGlobalSearch('');
                          navigateTo(res.route);
                        }}
                        className="w-full text-left px-4 py-2.5 border-b border-emerald-500/10 last:border-0 hover:bg-emerald-500/15 transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-medium text-emerald-50">{res.label}</p>
                        <p className="text-[11px] text-emerald-300/65">{res.sub}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <VoiceMicButton
              compact
              label={t.speakToSearch}
              onTranscript={(spoken) => {
                setVoiceError(null);
                setGlobalSearch(spoken);
                setSearchFocused(true);
              }}
              onError={(msg) => setVoiceError(msg)}
            />
          </div>

          {/* Right: Language Picker, Notifications, Profile, Emergency */}
          <div className="flex items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/25 bg-black/40 px-2.5 py-1.5 text-xs text-emerald-100">
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <select
                aria-label={t.languageLabel}
                value={lang}
                onChange={(e) => setLang(e.target.value as LanguageCode)}
                className="bg-transparent text-xs text-emerald-50 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-[#06110d] text-emerald-50">
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </label>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-xl border border-emerald-500/25 bg-black/35 text-emerald-200 hover:border-emerald-400/50 cursor-pointer"
                aria-label={t.notificationsTitle}
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-emerald-950 text-[10px] font-bold flex items-center justify-center font-mono-tabular">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-emerald-500/30 bg-[#06110d] shadow-2xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-emerald-500/20 flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-50">
                      {t.notificationsTitle} ({unreadNotifs.length} {t.unread})
                    </span>
                    {unreadNotifs.length > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        {t.markAllRead}
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-emerald-500/10">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-emerald-300/60 text-center">
                        {t.noNotifications}
                      </p>
                    ) : (
                      notifications.slice(0, 20).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={async () => {
                            if (!n.read) {
                              await markNotificationRead(profile.uid, n.id);
                            }
                            if (n.actionRoute) {
                              navigateTo(n.actionRoute as NavSection);
                            } else {
                              setNotifOpen(false);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-emerald-500/10 transition-colors cursor-pointer ${
                            n.read ? 'opacity-65' : 'bg-emerald-950/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-semibold ${
                                n.severity === 'urgent'
                                  ? 'text-rose-300'
                                  : n.severity === 'warning'
                                    ? 'text-amber-300'
                                    : 'text-emerald-100'
                              }`}
                            >
                              {n.title}
                            </span>
                            {!n.read && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-emerald-200/70 mt-1 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handlePortalModeChange('clinic')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
              title="Switch to Hospital & Clinic Portal"
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Clinic Portal</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('profile')}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-black/35 px-3 py-2 text-xs text-emerald-100 hover:border-emerald-400/50 cursor-pointer"
              title={t.navProfile}
            >
              <UserIcon className="w-4 h-4 text-emerald-400" />
              <span className="max-w-[110px] truncate">{profile.fullName}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('emergency')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500 shadow-[0_0_20px_rgba(225,29,72,0.35)] transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{t.emergencyButton}</span>
            </button>
          </div>
        </div>
        {voiceError && (
          <div className="px-4 py-2 border-t border-amber-500/25 bg-amber-950/40 text-xs text-amber-200 flex items-center justify-between">
            <span>{voiceError}</span>
            <button type="button" onClick={() => setVoiceError(null)} className="text-amber-300 underline cursor-pointer">
              {t.reminderDismiss}
            </button>
          </div>
        )}
      </header>

      {/* Main Shell: Sidebar + Content */}
      <div className="relative z-10 flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-emerald-500/20 bg-[#040b09]/85 backdrop-blur-xl p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const isEmergency = item.id === 'emergency';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition-colors cursor-pointer text-left ${
                  isActive
                    ? isEmergency
                      ? 'bg-rose-600/25 border border-rose-500/50 text-rose-100'
                      : 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-50'
                    : isEmergency
                      ? 'text-rose-300/85 hover:bg-rose-950/35 border border-transparent'
                      : 'text-emerald-200/80 hover:bg-emerald-500/10 hover:text-emerald-50 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isEmergency ? 'text-rose-400' : isActive ? 'text-emerald-400' : 'text-emerald-400/70'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-50 w-72 max-w-[85vw] bg-[#040b09] border-r border-emerald-500/25 p-4 space-y-1 overflow-y-auto">
              <div className="pb-3 mb-2 border-b border-emerald-500/20 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-emerald-50">{t.appName}</p>
                  <p className="text-[11px] font-mono-tabular text-emerald-300/70">{profile.patientId}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-emerald-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium cursor-pointer text-left ${
                      isActive
                        ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-50'
                        : 'text-emerald-200/80 hover:bg-emerald-500/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 mt-2 border-t border-emerald-500/20">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handlePortalModeChange('clinic');
                  }}
                  className="w-full flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-sm font-medium text-emerald-100 hover:bg-emerald-500/20 cursor-pointer text-left"
                >
                  <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Hospital / Clinic Portal</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Active View Surface */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto w-full">
          {/* Mobile Voice Search Strip */}
          <div className="md:hidden mb-4 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-emerald-400/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 220)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full rounded-xl border border-emerald-500/25 bg-black/50 pl-9 pr-3 py-2.5 text-xs text-emerald-50"
              />
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-emerald-500/30 bg-[#06110d] shadow-2xl overflow-hidden z-50">
                  {searchResults.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-emerald-300/70">{t.noSearchMatches}</p>
                  ) : (
                    searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onMouseDown={() => {
                          setGlobalSearch('');
                          navigateTo(res.route);
                        }}
                        className="w-full text-left px-4 py-2.5 border-b border-emerald-500/10 last:border-0 hover:bg-emerald-500/15"
                      >
                        <p className="text-xs font-medium text-emerald-50">{res.label}</p>
                        <p className="text-[11px] text-emerald-300/65">{res.sub}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <VoiceMicButton
              compact
              label={t.speakToSearch}
              onTranscript={(spoken) => {
                setVoiceError(null);
                setGlobalSearch(spoken);
                setSearchFocused(true);
              }}
              onError={(msg) => setVoiceError(msg)}
            />
          </div>
          {activeSection === 'dashboard' && (
            <DashboardView
              profile={profile}
              connections={connections}
              measurements={measurements}
              reports={allReports}
              medicines={medicines}
              appointments={appointments}
              bills={allBills}
              notifications={notifications}
              aiState={aiProcessing ? 'processing' : 'idle'}
              latestAiInsight={latestAiInsight}
              onNavigate={navigateTo}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              profile={profile}
              reports={allReports}
              prescriptions={prescriptions}
              onAiProcessingChange={setAiProcessing}
            />
          )}

          {activeSection === 'smartwatch' && (
            <SmartwatchView
              profile={profile}
              connections={connections}
              measurements={measurements}
              onAiProcessingChange={setAiProcessing}
            />
          )}

          {activeSection === 'agent' && (
            <AiAgentView
              profile={profile}
              connections={connections}
              measurements={measurements}
              reports={allReports}
              prescriptions={prescriptions}
              medicines={medicines}
              medicationLogs={medicationLogs}
              appointments={appointments}
              nutritionPlans={nutritionPlans}
              messages={aiThreads}
              onAiProcessingChange={setAiProcessing}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView
              profile={profile}
              reports={allReports}
              prescriptions={prescriptions}
              onAiProcessingChange={setAiProcessing}
            />
          )}

          {activeSection === 'nutrition' && (
            <NutritionView
              profile={profile}
              reports={allReports}
              prescriptions={prescriptions}
              nutritionPlans={nutritionPlans}
              onAiProcessingChange={setAiProcessing}
            />
          )}

          {activeSection === 'appointments' && (
            <AppointmentsView
              profile={profile}
              appointments={appointments}
              recurringSchedules={recurringSchedules}
              verifiedHospitals={verifiedHospitals}
              hospitalRequests={hospitalRequests}
            />
          )}

          {activeSection === 'medicines' && (
            <MedicinesView
              profile={profile}
              medicines={medicines}
              prescriptions={prescriptions}
              medicationLogs={medicationLogs}
              onTriggerTestReminder={(med) =>
                triggerReminder(
                  med,
                  `${new Date().toISOString().slice(0, 10)} ${med.scheduledTime}`,
                )
              }
            />
          )}

          {activeSection === 'bills' && (
            <BillsView
              profile={profile}
              bills={allBills}
              onCheckHospitalInbox={checkHospitalInbox}
              sharedBillIds={sharedBillIds}
              onPaySharedBill={handlePaySharedBill}
            />
          )}

          {activeSection === 'emergency' && (
            <EmergencyView profile={profile} measurements={measurements} medicines={medicines} />
          )}

          {activeSection === 'history' && (
            <HistoryView
              reports={allReports}
              measurements={measurements}
              prescriptions={prescriptions}
              medicationLogs={medicationLogs}
              appointments={appointments}
              nutritionPlans={nutritionPlans}
              notifications={notifications}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView profile={profile} connections={connections} auditLogs={auditLogs} />
          )}
        </main>
      </div>

      {/* Audible Medicine Reminder Modal (Requires Explicit STOP & Consumed/Not Consumed Action) */}
      {activeReminder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-md w-full rounded-2xl border border-emerald-400/50 bg-[#07130f] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
                  <BellRing className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-emerald-300">
                    {activeReminder.missedEscalated ? t.reminderMissedHeader : t.reminderHeader}
                  </p>
                  <h3 className="text-lg font-bold text-emerald-50">
                    {activeReminder.medicine.medicineName}
                  </h3>
                </div>
              </div>
              {activeReminder.soundPlaying && (
                <button
                  type="button"
                  onClick={handleStopAlarmOnly}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  {t.reminderStopSound}
                </button>
              )}
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-black/40 p-3.5 text-sm space-y-1">
              <p className="text-emerald-100 font-medium">
                {t.reminderDoseLabel}: {activeReminder.medicine.dosage} · {t.reminderTimeLabel}: {activeReminder.scheduledFor}
              </p>
              {activeReminder.medicine.instructions && (
                <p className="text-xs text-emerald-300/75">{activeReminder.medicine.instructions}</p>
              )}
            </div>

            {activeReminder.missedEscalated ? (
              <div className="space-y-3">
                <p className="text-sm text-rose-200 leading-relaxed">
                  {t.reminderMissedNote}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveReminder(null)}
                  className="w-full rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                >
                  {t.reminderDismiss}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-emerald-300/80">
                  {t.reminderConfirmNote}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleAcknowledgeReminder('consumed')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    {t.reminderTookIt}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAcknowledgeReminder('not_consumed')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 py-3 text-sm font-semibold text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    {t.reminderDidNotTake}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
