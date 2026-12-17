export type NavSection =
  | 'dashboard'
  | 'profile'
  | 'smartwatch'
  | 'agent'
  | 'reports'
  | 'nutrition'
  | 'appointments'
  | 'medicines'
  | 'bills'
  | 'emergency'
  | 'history'
  | 'settings';

export type AiCoreState = 'idle' | 'processing' | 'syncing' | 'alert';

export interface PatientProfile {
  uid: string;
  patientId: string;
  fullName: string;
  email: string;
  phone?: string;
  dob?: string;
  age?: number;
  heightCm?: number;
  weightKg?: number;
  bloodGroup?: string;
  allergies?: string[];
  existingConditions?: string[];
  previousSurgeries?: string[];
  dailyActivities?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  targetRestingHrMin?: number;
  targetRestingHrMax?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WearableProvider =
  | 'google_health_connect'
  | 'apple_healthkit'
  | 'fitbit_web_api'
  | 'garmin_connect'
  | 'withings'
  | 'web_bluetooth_hr';

export interface SmartwatchConnection {
  id: string;
  uid: string;
  provider: WearableProvider;
  deviceName: string;
  manufacturer?: string;
  status: 'connected' | 'disconnected' | 'pending_configuration' | 'sync_error';
  supportedMetrics: string[];
  lastSyncAt?: string;
  syncNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MetricType =
  | 'heart_rate'
  | 'resting_heart_rate'
  | 'spo2'
  | 'steps'
  | 'calories'
  | 'sleep_duration'
  | 'sleep_quality'
  | 'exercise_duration'
  | 'ecg_summary'
  | 'blood_pressure_systolic'
  | 'blood_pressure_diastolic';

export type RangeStatus = 'within_expected' | 'outside_expected' | 'requires_attention';

export interface HealthMeasurement {
  id: string;
  uid: string;
  connectionId?: string;
  source: string;
  metricType: MetricType;
  value: number;
  unit: string;
  activityState: 'resting' | 'active' | 'sleeping' | 'unknown';
  rangeStatus: RangeStatus;
  rangeNote?: string;
  recordedAt: string;
  createdAt?: unknown;
}

export type ReportCategory =
  | 'Blood Tests'
  | 'Haemoglobin'
  | 'Sugar Tests'
  | 'Lipid Profile'
  | 'Thyroid Tests'
  | 'Scans and X-rays'
  | 'Prescriptions'
  | 'General Checkups'
  | 'Other Reports';

export interface ReportKeyValue {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: 'normal' | 'low' | 'high' | 'critical' | 'unknown';
}

export interface MedicalReport {
  id: string;
  uid: string;
  patientId: string;
  title: string;
  category: ReportCategory;
  reportDate: string;
  labName?: string;
  fileName?: string;
  mimeType?: string;
  extractedSummary: string;
  keyValues?: ReportKeyValue[];
  aiExplanation?: string;
  trendComparison?: string;
  followUpSuggestion?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PrescriptionStatus = 'active' | 'previous' | 'discontinued' | 'unknown';

export interface PrescriptionRecord {
  id: string;
  uid: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  duration?: string;
  prescribedFor?: string;
  prescribedBy?: string;
  prescribedDate?: string;
  prescriptionStatus: PrescriptionStatus;
  linkedReportId?: string;
  instructions?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MedicineSchedule {
  id: string;
  uid: string;
  medicineName: string;
  dosage: string;
  frequency: string;
  scheduledTime: string;
  startDate?: string;
  endDate?: string;
  instructions?: string;
  prescriptionStatus: PrescriptionStatus;
  reminderEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MedicationLog {
  id: string;
  uid: string;
  medicineId: string;
  medicineName: string;
  scheduledFor: string;
  status: 'consumed' | 'not_consumed' | 'missed';
  notes?: string;
  createdAt?: unknown;
}

export interface AppointmentRecord {
  id: string;
  uid: string;
  doctorName: string;
  specialty?: string;
  clinicName?: string;
  appointmentDate: string;
  appointmentTime?: string;
  reason?: string;
  status: 'upcoming' | 'completed' | 'cancelled' | 'rescheduled';
  recurringScheduleId?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RecurringSchedule {
  id: string;
  uid: string;
  title: string;
  doctorName?: string;
  specialty?: string;
  clinicName?: string;
  intervalMonths: number;
  dayOfMonth: number;
  nextDueDate: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NutritionPlan {
  id: string;
  uid: string;
  nutrientName: string;
  latestValue?: string;
  referenceRange?: string;
  previousValue?: string;
  status: 'normal' | 'low' | 'high' | 'insufficient_data';
  recommendedFoods: string[];
  aiExplanation: string;
  followUpSuggestion?: string;
  previousPrescriptionNote?: string;
  createdAt?: unknown;
}

export interface BillRecord {
  id: string;
  uid: string;
  hospitalName: string;
  serviceDescription: string;
  billDate: string;
  amount: number;
  amountPaid?: number;
  currency: string;
  paymentStatus: 'paid' | 'partial' | 'pending' | 'overdue';
  receiptNumber?: string;
  lastPaymentAmount?: number;
  lastPaymentDate?: string;
  paymentNotes?: string;
  sentByHospital?: boolean;
  hospitalBillRef?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  uid: string;
  type:
    | 'appointment'
    | 'medicine_reminder'
    | 'missed_medicine'
    | 'report'
    | 'abnormal_reading'
    | 'device_disconnected'
    | 'ai_insight'
    | 'nutrition'
    | 'emergency';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'urgent';
  read: boolean;
  actionRoute?: string;
  createdAt?: unknown;
}

export interface EmergencyRecord {
  id: string;
  uid: string;
  symptoms: string;
  locationShared: boolean;
  medicalSummary: string;
  createdAt?: unknown;
}

export interface AiThreadMessage {
  id: string;
  uid: string;
  role: 'user' | 'assistant';
  content: string;
  sourcesUsed?: string[];
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  uid: string;
  action: string;
  resourceType: string;
  summary: string;
  createdAt?: unknown;
}

export type PortalMode = 'patient' | 'clinic';

export type HospitalFacilityType =
  | 'Hospital'
  | 'Clinic'
  | 'Multi-Specialty Clinic'
  | 'Diagnostic Lab';

export interface HospitalDirectoryRecord {
  id: string;
  ownerUid: string;
  hospitalName: string;
  facilityType: HospitalFacilityType;
  registrationNumber: string;
  directorName: string;
  phone: string;
  city: string;
  address: string;
  specialties: string[];
  verified: boolean;
  verificationSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppointmentRequestStatus = 'pending' | 'accepted' | 'declined' | 'completed';

export interface HospitalAppointmentRequest {
  id: string;
  hospitalId: string;
  hospitalOwnerUid: string;
  hospitalName: string;
  hospitalPhone?: string;
  patientUid: string;
  patientId: string;
  patientName: string;
  patientPhone: string;
  requestedDate: string;
  requestedTime: string;
  doctorName: string;
  reason?: string;
  status: AppointmentRequestStatus;
  hospitalNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedClinicalReport {
  id: string;
  hospitalId: string;
  hospitalOwnerUid: string;
  hospitalName: string;
  patientUid: string;
  patientId: string;
  patientName: string;
  title: string;
  category: ReportCategory;
  reportDate: string;
  labName?: string;
  fileName?: string;
  mimeType?: string;
  extractedSummary: string;
  keyValues?: ReportKeyValue[];
  aiExplanation?: string;
  followUpSuggestion?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedHospitalBill {
  id: string;
  hospitalId: string;
  hospitalOwnerUid: string;
  hospitalName: string;
  patientUid: string;
  patientId: string;
  patientName: string;
  serviceDescription: string;
  billDate: string;
  amount: number;
  amountPaid: number;
  currency: string;
  paymentStatus: 'paid' | 'partial' | 'pending' | 'overdue';
  receiptNumber?: string;
  lastPaymentAmount?: number;
  lastPaymentDate?: string;
  paymentNotes?: string;
  hospitalBillRef?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
