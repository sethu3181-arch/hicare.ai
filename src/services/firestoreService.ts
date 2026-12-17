import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  onSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, ensureFirestoreOnline, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  PatientProfile,
  SmartwatchConnection,
  HealthMeasurement,
  MedicalReport,
  PrescriptionRecord,
  MedicineSchedule,
  MedicationLog,
  AppointmentRecord,
  RecurringSchedule,
  NutritionPlan,
  BillRecord,
  NotificationItem,
  EmergencyRecord,
  AiThreadMessage,
  AuditLog,
  HospitalDirectoryRecord,
  HospitalAppointmentRequest,
  SharedClinicalReport,
  SharedHospitalBill,
} from '../types/health';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function generatePatientId(uid: string): string {
  const suffix = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase() || 'USER0001';
  return `HC-${suffix.slice(0, 4)}-${suffix.slice(4, 8).padEnd(4, 'X')}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function logAuditEvent(
  uid: string,
  action: string,
  resourceType: string,
  summary: string,
): Promise<void> {
  const id = makeDocId('audit');
  const path = `patients/${uid}/auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'patients', uid, 'auditLogs', id), {
      uid,
      action: action.slice(0, 80),
      resourceType: resourceType.slice(0, 80),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createNotification(
  uid: string,
  input: Omit<NotificationItem, 'id' | 'uid' | 'read' | 'createdAt'>,
): Promise<void> {
  const id = makeDocId('notif');
  const path = `patients/${uid}/notifications/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'notifications', id),
      stripUndefined({
        uid,
        type: input.type,
        title: input.title.slice(0, 160),
        message: input.message.slice(0, 600),
        severity: input.severity,
        read: false,
        actionRoute: input.actionRoute?.slice(0, 64),
        createdAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  const path = `patients/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'patients', uid, 'notifications', notificationId), {
      read: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function isOfflineOrTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('failed to get document')
  );
}

export async function ensurePatientProfile(
  uid: string,
  email: string,
  displayName: string,
): Promise<PatientProfile> {
  const path = `patients/${uid}`;
  const ref = doc(db, 'patients', uid);
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await ensureFirestoreOnline();
      const snap = await getDoc(ref);
      if (snap.exists()) {
        return snap.data() as PatientProfile;
      }
      const newProfile: PatientProfile = {
        uid,
        patientId: generatePatientId(uid),
        fullName: (displayName || email.split('@')[0] || 'Patient').slice(0, 120),
        email: email.slice(0, 160),
        allergies: [],
        existingConditions: [],
        previousSurgeries: [],
        targetRestingHrMin: 55,
        targetRestingHrMax: 95,
      };
      await setDoc(ref, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent(uid, 'PROFILE_CREATED', 'PatientProfile', `Initialized patient ID ${newProfile.patientId}`);
      return newProfile;
    } catch (err) {
      lastErr = err;
      if (attempt < 2 && isOfflineOrTransientError(err)) {
        await new Promise((r) => setTimeout(r, 750 * (attempt + 1)));
        continue;
      }
      break;
    }
  }
  handleFirestoreError(lastErr, OperationType.WRITE, path);
}

export async function updatePatientProfile(
  uid: string,
  updates: Partial<PatientProfile>,
): Promise<void> {
  const path = `patients/${uid}`;
  try {
    const allowed: Record<string, unknown> = stripUndefined({
      fullName: updates.fullName?.slice(0, 120),
      email: updates.email?.slice(0, 160),
      phone: updates.phone?.slice(0, 40),
      dob: updates.dob?.slice(0, 20),
      age: typeof updates.age === 'number' ? updates.age : undefined,
      heightCm: typeof updates.heightCm === 'number' ? updates.heightCm : undefined,
      weightKg: typeof updates.weightKg === 'number' ? updates.weightKg : undefined,
      bloodGroup: updates.bloodGroup?.slice(0, 12),
      allergies: updates.allergies?.slice(0, 30).map((s) => s.slice(0, 80)),
      existingConditions: updates.existingConditions?.slice(0, 30).map((s) => s.slice(0, 100)),
      previousSurgeries: updates.previousSurgeries?.slice(0, 30).map((s) => s.slice(0, 120)),
      dailyActivities: updates.dailyActivities?.slice(0, 500),
      emergencyContactName: updates.emergencyContactName?.slice(0, 120),
      emergencyContactPhone: updates.emergencyContactPhone?.slice(0, 40),
      targetRestingHrMin: typeof updates.targetRestingHrMin === 'number' ? updates.targetRestingHrMin : undefined,
      targetRestingHrMax: typeof updates.targetRestingHrMax === 'number' ? updates.targetRestingHrMax : undefined,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'patients', uid), allowed);
    await logAuditEvent(uid, 'PROFILE_UPDATED', 'PatientProfile', 'Updated patient demographics and clinical background');
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis?: unknown }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function subscribeSubcollection<T>(
  uid: string,
  subcollection: string,
  maxItems: number,
  onData: (items: T[]) => void,
  orderField = 'createdAt',
): Unsubscribe {
  const path = `patients/${uid}/${subcollection}`;
  const q = query(
    collection(db, 'patients', uid, subcollection),
    where('uid', '==', uid),
    limit(maxItems),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }) as T)
        .sort((a, b) => {
          const recA = a as Record<string, unknown>;
          const recB = b as Record<string, unknown>;
          const msA = extractTimestampMs(recA[orderField]) || extractTimestampMs(recA.createdAt);
          const msB = extractTimestampMs(recB[orderField]) || extractTimestampMs(recB.createdAt);
          return msB - msA;
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function saveSmartwatchConnection(
  uid: string,
  data: Omit<SmartwatchConnection, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
  existingId?: string,
): Promise<string> {
  const id = existingId ?? makeDocId('watch');
  const path = `patients/${uid}/smartwatchConnections/${id}`;
  try {
    if (existingId) {
      await updateDoc(
        doc(db, 'patients', uid, 'smartwatchConnections', id),
        stripUndefined({
          deviceName: data.deviceName.slice(0, 120),
          manufacturer: data.manufacturer?.slice(0, 80),
          status: data.status,
          supportedMetrics: data.supportedMetrics.slice(0, 20),
          lastSyncAt: data.lastSyncAt?.slice(0, 64),
          syncNotes: data.syncNotes?.slice(0, 400),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await setDoc(
        doc(db, 'patients', uid, 'smartwatchConnections', id),
        stripUndefined({
          uid,
          provider: data.provider,
          deviceName: data.deviceName.slice(0, 120),
          manufacturer: data.manufacturer?.slice(0, 80),
          status: data.status,
          supportedMetrics: data.supportedMetrics.slice(0, 20),
          lastSyncAt: data.lastSyncAt?.slice(0, 64),
          syncNotes: data.syncNotes?.slice(0, 400),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }
    if (data.status === 'disconnected') {
      await createNotification(uid, {
        type: 'device_disconnected',
        title: `${data.deviceName} disconnected`,
        message: 'Wearable synchronization paused. Reconnect your device to resume live monitoring.',
        severity: 'warning',
        actionRoute: 'smartwatch',
      });
    }
    await logAuditEvent(uid, 'WEARABLE_UPDATED', 'SmartwatchConnection', `${data.deviceName} (${data.status})`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function addHealthMeasurement(
  uid: string,
  measurement: Omit<HealthMeasurement, 'id' | 'uid' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('meas');
  const path = `patients/${uid}/healthMeasurements/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'healthMeasurements', id),
      stripUndefined({
        uid,
        connectionId: measurement.connectionId?.slice(0, 128),
        source: measurement.source.slice(0, 120),
        metricType: measurement.metricType,
        value: measurement.value,
        unit: measurement.unit.slice(0, 32),
        activityState: measurement.activityState,
        rangeStatus: measurement.rangeStatus,
        rangeNote: measurement.rangeNote?.slice(0, 400),
        recordedAt: measurement.recordedAt.slice(0, 64),
        createdAt: serverTimestamp(),
      }),
    );

    if (measurement.rangeStatus !== 'within_expected') {
      await createNotification(uid, {
        type: 'abnormal_reading',
        title: `Abnormal ${measurement.metricType.replace(/_/g, ' ')} reading`,
        message: `${measurement.value} ${measurement.unit} from ${measurement.source}. ${measurement.rangeNote ?? ''}`.slice(0, 580),
        severity: measurement.rangeStatus === 'requires_attention' ? 'urgent' : 'warning',
        actionRoute: 'smartwatch',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveMedicalReport(
  uid: string,
  report: Omit<MedicalReport, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('rep');
  const path = `patients/${uid}/medicalReports/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'medicalReports', id),
      stripUndefined({
        uid,
        patientId: report.patientId.slice(0, 32),
        title: report.title.slice(0, 160),
        category: report.category,
        reportDate: report.reportDate.slice(0, 32),
        labName: report.labName?.slice(0, 120),
        fileName: report.fileName?.slice(0, 180),
        mimeType: report.mimeType?.slice(0, 80),
        extractedSummary: report.extractedSummary.slice(0, 4000),
        keyValues: (report.keyValues ?? []).slice(0, 40),
        aiExplanation: report.aiExplanation?.slice(0, 5000),
        trendComparison: report.trendComparison?.slice(0, 2000),
        followUpSuggestion: report.followUpSuggestion?.slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await createNotification(uid, {
      type: 'report',
      title: `Report analyzed: ${report.title}`,
      message: `${report.category} report from ${report.reportDate} processed by HealthCare AI.`,
      severity: 'info',
      actionRoute: 'reports',
    });
    await logAuditEvent(uid, 'REPORT_UPLOADED', 'MedicalReport', `Uploaded & analyzed ${report.title}`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMedicalReport(uid: string, reportId: string): Promise<void> {
  const path = `patients/${uid}/medicalReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'patients', uid, 'medicalReports', reportId));
    await logAuditEvent(uid, 'REPORT_DELETED', 'MedicalReport', `Deleted report ${reportId}`);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function savePrescription(
  uid: string,
  rx: Omit<PrescriptionRecord, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('rx');
  const path = `patients/${uid}/prescriptions/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'prescriptions', id),
      stripUndefined({
        uid,
        medicineName: rx.medicineName.slice(0, 160),
        dosage: rx.dosage.slice(0, 80),
        frequency: rx.frequency.slice(0, 120),
        duration: rx.duration?.slice(0, 80),
        prescribedFor: rx.prescribedFor?.slice(0, 200),
        prescribedBy: rx.prescribedBy?.slice(0, 120),
        prescribedDate: rx.prescribedDate?.slice(0, 32),
        prescriptionStatus: rx.prescriptionStatus,
        linkedReportId: rx.linkedReportId?.slice(0, 128),
        instructions: rx.instructions?.slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await logAuditEvent(uid, 'PRESCRIPTION_SAVED', 'Prescription', `${rx.medicineName} (${rx.prescriptionStatus})`);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePrescriptionStatus(
  uid: string,
  prescriptionId: string,
  prescriptionStatus: PrescriptionRecord['prescriptionStatus'],
): Promise<void> {
  const path = `patients/${uid}/prescriptions/${prescriptionId}`;
  try {
    await updateDoc(doc(db, 'patients', uid, 'prescriptions', prescriptionId), {
      prescriptionStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveMedicineSchedule(
  uid: string,
  med: Omit<MedicineSchedule, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('med');
  const path = `patients/${uid}/medicines/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'medicines', id),
      stripUndefined({
        uid,
        medicineName: med.medicineName.slice(0, 160),
        dosage: med.dosage.slice(0, 80),
        frequency: med.frequency.slice(0, 120),
        scheduledTime: med.scheduledTime.slice(0, 16),
        startDate: med.startDate?.slice(0, 32),
        endDate: med.endDate?.slice(0, 32),
        instructions: med.instructions?.slice(0, 500),
        prescriptionStatus: med.prescriptionStatus,
        reminderEnabled: med.reminderEnabled,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleMedicineReminder(
  uid: string,
  medicineId: string,
  reminderEnabled: boolean,
): Promise<void> {
  const path = `patients/${uid}/medicines/${medicineId}`;
  try {
    await updateDoc(doc(db, 'patients', uid, 'medicines', medicineId), {
      reminderEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicineSchedule(uid: string, medicineId: string): Promise<void> {
  const path = `patients/${uid}/medicines/${medicineId}`;
  try {
    await deleteDoc(doc(db, 'patients', uid, 'medicines', medicineId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function logMedicationEvent(
  uid: string,
  log: Omit<MedicationLog, 'id' | 'uid' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('medlog');
  const path = `patients/${uid}/medicationLogs/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'medicationLogs', id),
      stripUndefined({
        uid,
        medicineId: log.medicineId.slice(0, 128),
        medicineName: log.medicineName.slice(0, 160),
        scheduledFor: log.scheduledFor.slice(0, 64),
        status: log.status,
        notes: log.notes?.slice(0, 300),
        createdAt: serverTimestamp(),
      }),
    );
    if (log.status === 'missed') {
      await createNotification(uid, {
        type: 'missed_medicine',
        title: `Missed dose: ${log.medicineName}`,
        message: `Scheduled reminder for ${log.scheduledFor} was not acknowledged within 5 minutes and was logged as missed.`,
        severity: 'warning',
        actionRoute: 'medicines',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveAppointment(
  uid: string,
  appt: Omit<AppointmentRecord, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('appt');
  const path = `patients/${uid}/appointments/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'appointments', id),
      stripUndefined({
        uid,
        doctorName: appt.doctorName.slice(0, 120),
        specialty: appt.specialty?.slice(0, 100),
        clinicName: appt.clinicName?.slice(0, 160),
        appointmentDate: appt.appointmentDate.slice(0, 32),
        appointmentTime: appt.appointmentTime?.slice(0, 16),
        reason: appt.reason?.slice(0, 400),
        status: appt.status,
        recurringScheduleId: appt.recurringScheduleId?.slice(0, 128),
        notes: appt.notes?.slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    await createNotification(uid, {
      type: 'appointment',
      title: `Appointment scheduled with ${appt.doctorName}`,
      message: `${appt.appointmentDate} ${appt.appointmentTime ?? ''} at ${appt.clinicName ?? 'Clinic'}`.trim(),
      severity: 'info',
      actionRoute: 'appointments',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAppointment(
  uid: string,
  appointmentId: string,
  updates: Partial<Pick<AppointmentRecord, 'appointmentDate' | 'appointmentTime' | 'status' | 'notes' | 'reason'>>,
): Promise<void> {
  const path = `patients/${uid}/appointments/${appointmentId}`;
  try {
    await updateDoc(
      doc(db, 'patients', uid, 'appointments', appointmentId),
      stripUndefined({
        appointmentDate: updates.appointmentDate?.slice(0, 32),
        appointmentTime: updates.appointmentTime?.slice(0, 16),
        status: updates.status,
        notes: updates.notes?.slice(0, 500),
        reason: updates.reason?.slice(0, 400),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveRecurringSchedule(
  uid: string,
  schedule: Omit<RecurringSchedule, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('rec');
  const path = `patients/${uid}/recurringSchedules/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'recurringSchedules', id),
      stripUndefined({
        uid,
        title: schedule.title.slice(0, 140),
        doctorName: schedule.doctorName?.slice(0, 120),
        specialty: schedule.specialty?.slice(0, 100),
        clinicName: schedule.clinicName?.slice(0, 160),
        intervalMonths: schedule.intervalMonths,
        dayOfMonth: schedule.dayOfMonth,
        nextDueDate: schedule.nextDueDate.slice(0, 32),
        active: schedule.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleRecurringSchedule(
  uid: string,
  scheduleId: string,
  active: boolean,
): Promise<void> {
  const path = `patients/${uid}/recurringSchedules/${scheduleId}`;
  try {
    await updateDoc(doc(db, 'patients', uid, 'recurringSchedules', scheduleId), {
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveNutritionPlan(
  uid: string,
  plan: Omit<NutritionPlan, 'id' | 'uid' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('nut');
  const path = `patients/${uid}/nutritionPlans/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'nutritionPlans', id),
      stripUndefined({
        uid,
        nutrientName: plan.nutrientName.slice(0, 100),
        latestValue: plan.latestValue?.slice(0, 64),
        referenceRange: plan.referenceRange?.slice(0, 80),
        previousValue: plan.previousValue?.slice(0, 64),
        status: plan.status,
        recommendedFoods: plan.recommendedFoods.slice(0, 20).map((s) => s.slice(0, 120)),
        aiExplanation: plan.aiExplanation.slice(0, 3000),
        followUpSuggestion: plan.followUpSuggestion?.slice(0, 1000),
        previousPrescriptionNote: plan.previousPrescriptionNote?.slice(0, 1000),
        createdAt: serverTimestamp(),
      }),
    );
    if (plan.status === 'low' || plan.status === 'high') {
      await createNotification(uid, {
        type: 'nutrition',
        title: `Nutrition insight: ${plan.nutrientName} (${plan.status})`,
        message: plan.aiExplanation.slice(0, 280),
        severity: 'info',
        actionRoute: 'nutrition',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function getBillPaid(
  bill: Pick<BillRecord, 'amount' | 'amountPaid' | 'paymentStatus'>,
): number {
  if (typeof bill.amountPaid === 'number' && Number.isFinite(bill.amountPaid)) {
    return Math.max(0, Math.min(bill.amount, Number(bill.amountPaid.toFixed(2))));
  }
  return bill.paymentStatus === 'paid' ? bill.amount : 0;
}

export function getBillRemaining(
  bill: Pick<BillRecord, 'amount' | 'amountPaid' | 'paymentStatus'>,
): number {
  return Math.max(0, Number((bill.amount - getBillPaid(bill)).toFixed(2)));
}

export async function saveBillRecord(
  uid: string,
  bill: Omit<BillRecord, 'id' | 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('bill');
  const path = `patients/${uid}/bills/${id}`;
  const cleanAmount = Math.max(0, Number(bill.amount.toFixed(2)));
  const initialPaid = Math.max(
    0,
    Math.min(
      cleanAmount,
      typeof bill.amountPaid === 'number' && Number.isFinite(bill.amountPaid)
        ? Number(bill.amountPaid.toFixed(2))
        : bill.paymentStatus === 'paid'
          ? cleanAmount
          : 0,
    ),
  );
  const resolvedStatus: BillRecord['paymentStatus'] =
    initialPaid >= cleanAmount && cleanAmount > 0
      ? 'paid'
      : initialPaid > 0
        ? 'partial'
        : bill.paymentStatus;

  const initialReceipt =
    bill.receiptNumber?.trim() ||
    (initialPaid > 0 ? `RCP-${Date.now().toString().slice(-6)}` : undefined);

  const remaining = Math.max(0, Number((cleanAmount - initialPaid).toFixed(2)));
  const initialNotes =
    bill.paymentNotes?.trim() ||
    (initialPaid > 0
      ? `${bill.billDate} | ${initialReceipt ?? 'Receipt'} | Paid ${bill.currency} ${initialPaid.toFixed(2)} | Remaining ${bill.currency} ${remaining.toFixed(2)}`
      : undefined);

  try {
    await setDoc(
      doc(db, 'patients', uid, 'bills', id),
      stripUndefined({
        uid,
        hospitalName: bill.hospitalName.slice(0, 160),
        serviceDescription: bill.serviceDescription.slice(0, 300),
        billDate: bill.billDate.slice(0, 32),
        amount: cleanAmount,
        amountPaid: initialPaid,
        currency: bill.currency.slice(0, 8),
        paymentStatus: resolvedStatus,
        receiptNumber: initialReceipt?.slice(0, 64),
        lastPaymentAmount: initialPaid > 0 ? initialPaid : undefined,
        lastPaymentDate: initialPaid > 0 ? (bill.lastPaymentDate || bill.billDate).slice(0, 32) : undefined,
        paymentNotes: initialNotes?.slice(0, 2000),
        sentByHospital: bill.sentByHospital,
        hospitalBillRef: bill.hospitalBillRef?.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    if (bill.sentByHospital) {
      await createNotification(uid, {
        type: 'ai_insight',
        title: `New hospital bill from ${bill.hospitalName}`,
        message: `${bill.serviceDescription} · Total ${bill.currency} ${cleanAmount.toFixed(2)} · Remaining ${bill.currency} ${remaining.toFixed(2)}`,
        severity: remaining > 0 ? 'warning' : 'info',
        actionRoute: 'bills',
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordBillPayment(
  uid: string,
  bill: BillRecord,
  paymentAmount: number,
  receiptNumber?: string,
  paymentDate?: string,
  sourceNote?: string,
): Promise<{ newAmountPaid: number; remainingAmount: number; receiptNumber: string; fullyPaid: boolean }> {
  const path = `patients/${uid}/bills/${bill.id}`;
  const currentPaid = getBillPaid(bill);
  const currentRemaining = getBillRemaining(bill);
  const cleanPay = Math.max(0, Math.min(currentRemaining, Number(paymentAmount.toFixed(2))));
  const newAmountPaid = Math.min(bill.amount, Number((currentPaid + cleanPay).toFixed(2)));
  const remainingAmount = Math.max(0, Number((bill.amount - newAmountPaid).toFixed(2)));
  const fullyPaid = remainingAmount <= 0.005;
  const resolvedDate = (paymentDate?.trim() || new Date().toISOString().slice(0, 10)).slice(0, 32);
  const resolvedReceipt = (receiptNumber?.trim() || `RCP-${Date.now().toString().slice(-6)}`).slice(0, 64);

  const ledgerEntry = `${resolvedDate} | ${resolvedReceipt} | Paid ${bill.currency} ${cleanPay.toFixed(2)} | Left ${bill.currency} ${remainingAmount.toFixed(2)}${sourceNote ? ` (${sourceNote})` : ''}`;
  const updatedNotes = [bill.paymentNotes?.trim(), ledgerEntry]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  try {
    await updateDoc(doc(db, 'patients', uid, 'bills', bill.id), {
      amountPaid: fullyPaid ? bill.amount : newAmountPaid,
      paymentStatus: fullyPaid ? 'paid' : 'partial',
      receiptNumber: resolvedReceipt,
      lastPaymentAmount: cleanPay,
      lastPaymentDate: resolvedDate,
      paymentNotes: updatedNotes,
      updatedAt: serverTimestamp(),
    });
    await createNotification(uid, {
      type: 'ai_insight',
      title: `Payment deducted · ${bill.hospitalName}`,
      message: `Receipt ${resolvedReceipt}: Paid ${bill.currency} ${cleanPay.toFixed(2)}. Remaining balance: ${bill.currency} ${remainingAmount.toFixed(2)}.`,
      severity: 'info',
      actionRoute: 'bills',
    });
    await logAuditEvent(
      uid,
      'BILL_PAYMENT_DEDUCTED',
      'BillRecord',
      `Deducted ${bill.currency} ${cleanPay.toFixed(2)} (${resolvedReceipt}); remaining ${bill.currency} ${remainingAmount.toFixed(2)}`,
    );
    return {
      newAmountPaid: fullyPaid ? bill.amount : newAmountPaid,
      remainingAmount,
      receiptNumber: resolvedReceipt,
      fullyPaid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markBillPaid(uid: string, bill: BillRecord): Promise<void> {
  const remaining = getBillRemaining(bill);
  if (remaining <= 0 && bill.paymentStatus === 'paid') return;
  await recordBillPayment(uid, bill, remaining > 0 ? remaining : bill.amount);
}

export async function saveEmergencyRecord(
  uid: string,
  record: Omit<EmergencyRecord, 'id' | 'uid' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('emg');
  const path = `patients/${uid}/emergencyRecords/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'emergencyRecords', id),
      stripUndefined({
        uid,
        symptoms: record.symptoms.slice(0, 1000),
        locationShared: record.locationShared,
        medicalSummary: record.medicalSummary.slice(0, 3000),
        createdAt: serverTimestamp(),
      }),
    );
    await createNotification(uid, {
      type: 'emergency',
      title: 'Emergency assistance activated',
      message: `Prepared medical summary for symptoms: ${record.symptoms.slice(0, 120)}`,
      severity: 'urgent',
      actionRoute: 'emergency',
    });
    await logAuditEvent(uid, 'EMERGENCY_ACTIVATED', 'EmergencyRecord', 'Emergency triage & summary prepared');
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveAiMessage(
  uid: string,
  msg: Omit<AiThreadMessage, 'id' | 'uid' | 'createdAt'>,
): Promise<string> {
  const id = makeDocId('msg');
  const path = `patients/${uid}/aiThreads/${id}`;
  try {
    await setDoc(
      doc(db, 'patients', uid, 'aiThreads', id),
      stripUndefined({
        uid,
        role: msg.role,
        content: msg.content.slice(0, 8000),
        sourcesUsed: msg.sourcesUsed?.slice(0, 15).map((s) => s.slice(0, 120)),
        createdAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearNutritionPlans(uid: string): Promise<void> {
  const path = `patients/${uid}/nutritionPlans`;
  try {
    const q = query(collection(db, 'patients', uid, 'nutritionPlans'), where('uid', '==', uid), limit(30));
    const snap = await getDocs(q);
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Hospital / Clinic Portal & Two-Party Shared Helpers
// =========================================================================

export async function saveVerifiedHospital(
  ownerUid: string,
  hospital: Omit<HospitalDirectoryRecord, 'id' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('hosp');
  const path = `hospitals/${id}`;
  try {
    await setDoc(
      doc(db, 'hospitals', id),
      stripUndefined({
        ownerUid,
        hospitalName: hospital.hospitalName.trim().slice(0, 160),
        facilityType: hospital.facilityType,
        registrationNumber: hospital.registrationNumber.trim().slice(0, 80),
        directorName: hospital.directorName.trim().slice(0, 120),
        phone: hospital.phone.trim().slice(0, 40),
        city: hospital.city.trim().slice(0, 100),
        address: hospital.address.trim().slice(0, 240),
        specialties: hospital.specialties.slice(0, 20).map((s) => s.trim().slice(0, 80)).filter(Boolean),
        verified: true,
        verificationSummary: hospital.verificationSummary.trim().slice(0, 1000) || 'Verified medical facility',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeVerifiedHospitals(
  onData: (items: HospitalDirectoryRecord[]) => void,
): Unsubscribe {
  const path = 'hospitals';
  const q = query(collection(db, path), where('verified', '==', true), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HospitalDirectoryRecord, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeOwnerHospitals(
  ownerUid: string,
  onData: (items: HospitalDirectoryRecord[]) => void,
): Unsubscribe {
  const path = 'hospitals';
  const q = query(collection(db, path), where('ownerUid', '==', ownerUid), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HospitalDirectoryRecord, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function sendHospitalAppointmentRequest(
  input: Omit<HospitalAppointmentRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('req');
  const path = `hospitalAppointmentRequests/${id}`;
  try {
    await setDoc(
      doc(db, 'hospitalAppointmentRequests', id),
      stripUndefined({
        hospitalId: input.hospitalId.slice(0, 128),
        hospitalOwnerUid: input.hospitalOwnerUid.slice(0, 128),
        hospitalName: input.hospitalName.slice(0, 160),
        hospitalPhone: input.hospitalPhone?.slice(0, 40),
        patientUid: input.patientUid.slice(0, 128),
        patientId: input.patientId.slice(0, 32),
        patientName: input.patientName.slice(0, 120),
        patientPhone: (input.patientPhone || '').slice(0, 40),
        requestedDate: input.requestedDate.slice(0, 32),
        requestedTime: (input.requestedTime || '10:00').slice(0, 16),
        doctorName: (input.doctorName || 'Any Available Doctor').slice(0, 120),
        reason: input.reason?.slice(0, 400),
        status: 'pending',
        hospitalNote: input.hospitalNote?.slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateHospitalAppointmentRequest(
  requestId: string,
  updates: Partial<Pick<HospitalAppointmentRequest, 'status' | 'doctorName' | 'hospitalNote' | 'requestedDate' | 'requestedTime' | 'reason'>>,
): Promise<void> {
  const path = `hospitalAppointmentRequests/${requestId}`;
  try {
    await updateDoc(
      doc(db, 'hospitalAppointmentRequests', requestId),
      stripUndefined({
        status: updates.status,
        doctorName: updates.doctorName?.slice(0, 120),
        hospitalNote: updates.hospitalNote?.slice(0, 500),
        requestedDate: updates.requestedDate?.slice(0, 32),
        requestedTime: updates.requestedTime?.slice(0, 16),
        reason: updates.reason?.slice(0, 400),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeHospitalRequestsForClinic(
  hospitalOwnerUid: string,
  onData: (items: HospitalAppointmentRequest[]) => void,
): Unsubscribe {
  const path = 'hospitalAppointmentRequests';
  const q = query(collection(db, path), where('hospitalOwnerUid', '==', hospitalOwnerUid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HospitalAppointmentRequest, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeHospitalRequestsForPatient(
  patientUid: string,
  onData: (items: HospitalAppointmentRequest[]) => void,
): Unsubscribe {
  const path = 'hospitalAppointmentRequests';
  const q = query(collection(db, path), where('patientUid', '==', patientUid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HospitalAppointmentRequest, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function saveSharedClinicalReport(
  report: Omit<SharedClinicalReport, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('crep');
  const path = `sharedClinicalReports/${id}`;
  try {
    await setDoc(
      doc(db, 'sharedClinicalReports', id),
      stripUndefined({
        hospitalId: report.hospitalId.slice(0, 128),
        hospitalOwnerUid: report.hospitalOwnerUid.slice(0, 128),
        hospitalName: report.hospitalName.slice(0, 160),
        patientUid: report.patientUid.slice(0, 128),
        patientId: report.patientId.slice(0, 32),
        patientName: report.patientName.slice(0, 120),
        title: report.title.slice(0, 160),
        category: report.category,
        reportDate: report.reportDate.slice(0, 32),
        labName: report.labName?.slice(0, 120),
        fileName: report.fileName?.slice(0, 180),
        mimeType: report.mimeType?.slice(0, 80),
        extractedSummary: report.extractedSummary.slice(0, 4000),
        keyValues: report.keyValues?.slice(0, 40),
        aiExplanation: report.aiExplanation?.slice(0, 5000),
        followUpSuggestion: report.followUpSuggestion?.slice(0, 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeSharedReportsForClinic(
  hospitalOwnerUid: string,
  onData: (items: SharedClinicalReport[]) => void,
): Unsubscribe {
  const path = 'sharedClinicalReports';
  const q = query(collection(db, path), where('hospitalOwnerUid', '==', hospitalOwnerUid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SharedClinicalReport, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeSharedReportsForPatient(
  patientUid: string,
  onData: (items: SharedClinicalReport[]) => void,
): Unsubscribe {
  const path = 'sharedClinicalReports';
  const q = query(collection(db, path), where('patientUid', '==', patientUid), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SharedClinicalReport, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export async function saveSharedHospitalBill(
  bill: Omit<SharedHospitalBill, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const id = makeDocId('cbill');
  const path = `sharedHospitalBills/${id}`;
  const cleanAmount = Math.max(0, Number(bill.amount.toFixed(2)));
  const cleanPaid = Math.max(0, Math.min(cleanAmount, Number((bill.amountPaid || 0).toFixed(2))));
  const remaining = Math.max(0, Number((cleanAmount - cleanPaid).toFixed(2)));
  const status: SharedHospitalBill['paymentStatus'] =
    cleanPaid >= cleanAmount && cleanAmount > 0
      ? 'paid'
      : cleanPaid > 0
        ? 'partial'
        : bill.paymentStatus;
  const receipt =
    bill.receiptNumber?.trim() || (cleanPaid > 0 ? `RCP-${Date.now().toString().slice(-6)}` : undefined);
  const notes =
    bill.paymentNotes?.trim() ||
    (cleanPaid > 0
      ? `${bill.billDate} | ${receipt ?? 'Receipt'} | Paid ${bill.currency} ${cleanPaid.toFixed(2)} | Remaining ${bill.currency} ${remaining.toFixed(2)}`
      : undefined);

  try {
    await setDoc(
      doc(db, 'sharedHospitalBills', id),
      stripUndefined({
        hospitalId: bill.hospitalId.slice(0, 128),
        hospitalOwnerUid: bill.hospitalOwnerUid.slice(0, 128),
        hospitalName: bill.hospitalName.slice(0, 160),
        patientUid: bill.patientUid.slice(0, 128),
        patientId: bill.patientId.slice(0, 32),
        patientName: bill.patientName.slice(0, 120),
        serviceDescription: bill.serviceDescription.slice(0, 300),
        billDate: bill.billDate.slice(0, 32),
        amount: cleanAmount,
        amountPaid: cleanPaid,
        currency: (bill.currency || 'USD').slice(0, 8),
        paymentStatus: status,
        receiptNumber: receipt?.slice(0, 64),
        lastPaymentAmount: cleanPaid > 0 ? cleanPaid : undefined,
        lastPaymentDate: cleanPaid > 0 ? bill.billDate.slice(0, 32) : undefined,
        paymentNotes: notes?.slice(0, 2000),
        hospitalBillRef: bill.hospitalBillRef?.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordSharedBillPayment(
  bill: SharedHospitalBill,
  paymentAmount: number,
  receiptNumber?: string,
  paymentDate?: string,
  sourceNote?: string,
): Promise<{ newAmountPaid: number; remainingAmount: number; receiptNumber: string; fullyPaid: boolean }> {
  const path = `sharedHospitalBills/${bill.id}`;
  const currentPaid = getBillPaid(bill);
  const currentRemaining = getBillRemaining(bill);
  const cleanPay = Math.max(0, Math.min(currentRemaining, Number(paymentAmount.toFixed(2))));
  const newAmountPaid = Math.min(bill.amount, Number((currentPaid + cleanPay).toFixed(2)));
  const remainingAmount = Math.max(0, Number((bill.amount - newAmountPaid).toFixed(2)));
  const fullyPaid = remainingAmount <= 0.005;
  const resolvedDate = (paymentDate?.trim() || new Date().toISOString().slice(0, 10)).slice(0, 32);
  const resolvedReceipt = (receiptNumber?.trim() || `RCP-${Date.now().toString().slice(-6)}`).slice(0, 64);

  const ledgerEntry = `${resolvedDate} | ${resolvedReceipt} | Paid ${bill.currency} ${cleanPay.toFixed(2)} | Left ${bill.currency} ${remainingAmount.toFixed(2)}${sourceNote ? ` (${sourceNote})` : ''}`;
  const updatedNotes = [bill.paymentNotes?.trim(), ledgerEntry]
    .filter(Boolean)
    .join('\n')
    .slice(0, 2000);

  try {
    await updateDoc(doc(db, 'sharedHospitalBills', bill.id), {
      amountPaid: fullyPaid ? bill.amount : newAmountPaid,
      paymentStatus: fullyPaid ? 'paid' : 'partial',
      receiptNumber: resolvedReceipt,
      lastPaymentAmount: cleanPay,
      lastPaymentDate: resolvedDate,
      paymentNotes: updatedNotes,
      updatedAt: serverTimestamp(),
    });
    return {
      newAmountPaid: fullyPaid ? bill.amount : newAmountPaid,
      remainingAmount,
      receiptNumber: resolvedReceipt,
      fullyPaid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeSharedBillsForClinic(
  hospitalOwnerUid: string,
  onData: (items: SharedHospitalBill[]) => void,
): Unsubscribe {
  const path = 'sharedHospitalBills';
  const q = query(collection(db, path), where('hospitalOwnerUid', '==', hospitalOwnerUid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SharedHospitalBill, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}

export function subscribeSharedBillsForPatient(
  patientUid: string,
  onData: (items: SharedHospitalBill[]) => void,
): Unsubscribe {
  const path = 'sharedHospitalBills';
  const q = query(collection(db, path), where('patientUid', '==', patientUid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SharedHospitalBill, 'id'>),
      }));
      rows.sort((a, b) => extractTimestampMs(b.createdAt) - extractTimestampMs(a.createdAt));
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path),
  );
}
