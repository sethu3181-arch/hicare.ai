import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Repeat,
  CalendarCheck,
  XCircle,
  PhoneCall,
  MapPin,
  ExternalLink,
  CheckCircle2,
  Building2,
  ShieldCheck,
  Send,
  Search,
} from 'lucide-react';
import type {
  AppointmentRecord,
  HospitalAppointmentRequest,
  HospitalDirectoryRecord,
  PatientProfile,
  RecurringSchedule,
} from '../types/health';
import {
  saveAppointment,
  saveRecurringSchedule,
  sendHospitalAppointmentRequest,
  toggleRecurringSchedule,
  updateAppointment,
} from '../services/firestoreService';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../lib/LanguageContext';
import { ReadAloudButton, VoiceMicButton } from '../components/VoiceMicButton';

interface AppointmentsViewProps {
  profile: PatientProfile;
  appointments: AppointmentRecord[];
  recurringSchedules: RecurringSchedule[];
  verifiedHospitals?: HospitalDirectoryRecord[];
  hospitalRequests?: HospitalAppointmentRequest[];
}

interface ClinicResult {
  name?: string;
  url: string;
  phone?: string;
  address?: string;
}

const HELP_TOPIC_CHIPS = [
  'General Checkup (Any Doctor)',
  'Fever, Cold, or Cough',
  'Heart or Blood Pressure',
  'Joint, Knee, or Back Pain',
  'Eye or Ear Check',
  'Stomach or Blood Sugar',
];

function computeNextDate(intervalMonths: number, dayOfMonth: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + intervalMonths, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(dayOfMonth, maxDay));
  return target.toISOString().slice(0, 10);
}

function sanitizeTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

function extractPhoneFromNotes(notes?: string): string | null {
  if (!notes) return null;
  const match = notes.match(/Phone:\s*([+\d][\d\s\-().]{5,}\d)/i);
  return match?.[1]?.trim() || null;
}

export function AppointmentsView({
  profile,
  appointments,
  recurringSchedules,
  verifiedHospitals = [],
  hospitalRequests = [],
}: AppointmentsViewProps) {
  const { t, meta } = useLanguage();
  const [doctorName, setDoctorName] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [clinicPhone, setClinicPhone] = useState('');
  const [patientPhone, setPatientPhone] = useState(profile.phone || '');
  const [selectedHospital, setSelectedHospital] = useState<HospitalDirectoryRecord | null>(null);
  const [inAppQuery, setInAppQuery] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('10:00');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Side Clinic / Hospital Phone Finder state
  const [helpNeed, setHelpNeed] = useState('');
  const [areaText, setAreaText] = useState('');
  const [locatingClinics, setLocatingClinics] = useState(false);
  const [searchingClinics, setSearchingClinics] = useState(false);
  const [clinics, setClinics] = useState<ClinicResult[]>([]);
  const [clinicAdvice, setClinicAdvice] = useState<string | null>(null);
  const [clinicError, setClinicError] = useState<string | null>(null);

  // Recurring Checkup Schedule Form
  const [recTitle, setRecTitle] = useState('');
  const [recDoctor, setRecDoctor] = useState('');
  const [recInterval, setRecInterval] = useState('3');
  const [recDay, setRecDay] = useState('22');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const filteredVerifiedHospitals = useMemo(() => {
    const q = inAppQuery.trim().toLowerCase();
    if (!q) return verifiedHospitals;
    return verifiedHospitals.filter(
      (h) =>
        h.hospitalName.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.address.toLowerCase().includes(q) ||
        h.specialties.some((s) => s.toLowerCase().includes(q)),
    );
  }, [verifiedHospitals, inAppQuery]);

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appointmentDate) return;
    setError(null);
    setSavedNotice(null);

    const resolvedDoctor =
      doctorName.trim() || selectedHospital?.directorName || clinicName.trim() || 'General Clinic / Any Doctor';

    // Duplicate check
    const duplicate = appointments.find(
      (a) =>
        a.status === 'upcoming' &&
        a.doctorName.toLowerCase() === resolvedDoctor.toLowerCase() &&
        a.appointmentDate === appointmentDate,
    );
    if (duplicate && !selectedHospital) {
      setError('You already saved a visit for this doctor or clinic on that date.');
      return;
    }

    setSaving(true);
    try {
      if (selectedHospital) {
        await sendHospitalAppointmentRequest({
          hospitalId: selectedHospital.id,
          hospitalOwnerUid: selectedHospital.ownerUid,
          hospitalName: selectedHospital.hospitalName,
          hospitalPhone: selectedHospital.phone,
          patientUid: profile.uid,
          patientId: profile.patientId,
          patientName: profile.fullName,
          patientPhone: patientPhone.trim() || profile.phone || '',
          requestedDate: appointmentDate,
          requestedTime: appointmentTime || '10:00',
          doctorName: resolvedDoctor,
          reason: reason.trim() || undefined,
        });
      }

      await saveAppointment(profile.uid, {
        doctorName: resolvedDoctor,
        specialty: specialty.trim() || undefined,
        clinicName: selectedHospital?.hospitalName || clinicName.trim() || undefined,
        appointmentDate,
        appointmentTime,
        reason: reason.trim() || undefined,
        notes: (selectedHospital?.phone || clinicPhone.trim())
          ? `Phone: ${selectedHospital?.phone || clinicPhone.trim()}`
          : undefined,
        status: 'upcoming',
      });

      const targetHospitalName = selectedHospital?.hospitalName;
      setDoctorName('');
      setSpecialty('');
      setClinicName('');
      setClinicPhone('');
      setSelectedHospital(null);
      setReason('');
      setSavedNotice(
        targetHospitalName
          ? `Request sent directly to ${targetHospitalName}! They can now see your name, phone, and time and click Accept Request.`
          : 'Visit saved in your calendar. Remember to call the clinic directly if you still need to confirm a time with them.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save appointment.');
    } finally {
      setSaving(false);
    }
  };

  const handleFindClinics = async (useGps: boolean) => {
    setClinicError(null);
    setSearchingClinics(true);
    let coords: { latitude: number; longitude: number } | null = null;

    if (useGps && navigator.geolocation) {
      setLocatingClinics(true);
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 8000,
          }),
        );
        coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      } catch {
        setClinicError('Could not check your location automatically. Please type or speak your city or neighborhood below.');
      } finally {
        setLocatingClinics(false);
      }
    }

    try {
      const res = await apiRequest<{
        guidanceMarkdown: string;
        hospitals: ClinicResult[];
      }>('/api/ai/emergency-hospitals', {
        body: {
          mode: 'clinic',
          symptoms: helpNeed.trim() || 'General health checkup — unsure which doctor to visit',
          latitude: coords?.latitude,
          longitude: coords?.longitude,
          locationText: areaText.trim() || undefined,
          patientContext: {
            age: profile.age,
            existingConditions: profile.existingConditions,
            allergies: profile.allergies,
          },
          language: `${meta.englishName} (${meta.nativeName})`,
        },
      });
      setClinics(res.hospitals ?? []);
      setClinicAdvice(res.guidanceMarkdown || null);
    } catch (err) {
      setClinicError(
        err instanceof Error ? err.message : 'Unable to search nearby clinics right now.',
      );
    } finally {
      setSearchingClinics(false);
    }
  };

  const handleSelectClinic = (clinic: ClinicResult) => {
    if (clinic.name) setClinicName(clinic.name);
    if (clinic.phone) setClinicPhone(clinic.phone);
    if (helpNeed.trim() && !reason.trim()) setReason(helpNeed.trim());
    if (!specialty.trim()) setSpecialty('General Checkup');
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return;
    const months = Math.max(1, Math.min(24, Number(recInterval) || 3));
    const day = Math.max(1, Math.min(31, Number(recDay) || 22));
    const nextDueDate = computeNextDate(months, day);

    const scheduleId = await saveRecurringSchedule(profile.uid, {
      title: recTitle.trim(),
      doctorName: recDoctor.trim() || undefined,
      intervalMonths: months,
      dayOfMonth: day,
      nextDueDate,
      active: true,
    });

    const exists = appointments.some(
      (a) =>
        a.status === 'upcoming' &&
        a.appointmentDate === nextDueDate &&
        a.recurringScheduleId === scheduleId,
    );
    if (!exists) {
      await saveAppointment(profile.uid, {
        doctorName: recDoctor.trim() || 'Any General Doctor',
        reason: `${recTitle.trim()} (Every ${months} months on day ${day})`,
        appointmentDate: nextDueDate,
        appointmentTime: '09:30',
        status: 'upcoming',
        recurringScheduleId: scheduleId,
      });
    }

    setRecTitle('');
    setRecDoctor('');
  };

  const handleRescheduleSave = async (id: string) => {
    if (!rescheduleDate) return;
    await updateAppointment(profile.uid, id, {
      appointmentDate: rescheduleDate,
      status: 'rescheduled',
    });
    setRescheduleId(null);
    setRescheduleDate('');
  };

  const upcoming = appointments.filter((a) => a.status === 'upcoming' || a.status === 'rescheduled');
  const past = appointments.filter((a) => a.status === 'completed' || a.status === 'cancelled');

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5">
        <h2 className="text-xl font-bold text-emerald-50">{t.appointmentsTitle}</h2>
        <p className="text-sm text-emerald-300/75 mt-1">{t.appointmentsSubtitle}</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Top Row: Left = Add Visit Form, Right (at side) = Find & Call Nearby Clinic/Hospital */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Book / Send Request Visit */}
        <form
          onSubmit={handleBookAppointment}
          className="lg:col-span-6 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-emerald-100 flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-emerald-400" />
              {selectedHospital
                ? `Send Request to ${selectedHospital.hospitalName}`
                : 'Save a Doctor or Clinic Visit'}
            </h3>
            {selectedHospital && (
              <button
                type="button"
                onClick={() => setSelectedHospital(null)}
                className="text-xs text-cyan-300 underline cursor-pointer"
              >
                Clear Selected Hospital
              </button>
            )}
          </div>
          {selectedHospital && (
            <div className="rounded-lg border border-cyan-500/35 bg-cyan-950/25 px-3 py-2 text-xs text-cyan-100">
              This request will go directly to <strong>{selectedHospital.hospitalName}</strong> with your Name, Phone Number, and Appointment Time so they can accept it.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-emerald-200/85">{t.doctorNameOptional}</span>
              <input
                type="text"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="e.g. Any General Doctor, or Dr. Sharma"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Hospital or Clinic Name</span>
              <input
                type="text"
                value={clinicName}
                onChange={(e) => {
                  setClinicName(e.target.value);
                  if (selectedHospital && e.target.value !== selectedHospital.hospitalName) {
                    setSelectedHospital(null);
                  }
                }}
                placeholder="Pick from verified list on the right or type"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Your Contact Phone (Sent to Clinic)</span>
              <input
                type="tel"
                value={patientPhone}
                onChange={(e) => setPatientPhone(e.target.value)}
                placeholder="Your phone number for clinic call back"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 font-mono-tabular text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Visit Date</span>
              <input
                type="date"
                required
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Time</span>
              <input
                type="time"
                value={appointmentTime}
                onChange={(e) => setAppointmentTime(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 font-mono-tabular text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Type of Doctor (Optional)</span>
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="General Checkup / Heart / Eye"
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/85">Reason for Visit</span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Blood check, medicine review..."
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2.5 text-sm text-emerald-50"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-400 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {saving
              ? 'Sending...'
              : selectedHospital
                ? `Send Appointment Request to ${selectedHospital.hospitalName}`
                : 'Save Visit to My Calendar'}
          </button>
        </form>

        {/* Side Panel: Search Verified App Hospitals + Nearby Hospital Phone Directory */}
        <div className="lg:col-span-6 rounded-xl border border-emerald-500/30 bg-[#07110e]/90 p-5 space-y-4">
          {/* Verified In-App Hospitals & Clinics Search */}
          <div className="space-y-2.5 pb-3 border-b border-emerald-500/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-cyan-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                Verified Hospitals &amp; Clinics ({verifiedHospitals.length})
              </h3>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-emerald-400/70 absolute left-3 top-2.5" />
              <input
                type="text"
                value={inAppQuery}
                onChange={(e) => setInAppQuery(e.target.value)}
                placeholder="Search hospital name, city, or service..."
                className="w-full rounded-lg border border-cyan-500/30 bg-black/45 pl-8 pr-3 py-2 text-xs text-emerald-50"
              />
            </div>

            {filteredVerifiedHospitals.length === 0 ? (
              <p className="text-xs text-emerald-300/65">
                {verifiedHospitals.length === 0
                  ? 'No hospitals registered inside the app yet. A clinic can register via Hospital / Clinic Login.'
                  : 'No verified hospital matched your search.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {filteredVerifiedHospitals.map((h) => {
                  const active = selectedHospital?.id === h.id;
                  return (
                    <div
                      key={h.id}
                      className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        active
                          ? 'border-cyan-400 bg-cyan-950/30'
                          : 'border-cyan-500/25 bg-black/40'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-emerald-50">{h.hospitalName}</p>
                          <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                            {h.facilityType}
                          </span>
                        </div>
                        <p className="text-[11px] text-emerald-200/80">
                          {h.city} · {h.address}
                        </p>
                        {h.specialties.length > 0 && (
                          <p className="text-[11px] text-cyan-300/75">
                            {h.specialties.slice(0, 4).join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedHospital(h);
                            setClinicName(h.hospitalName);
                            setClinicPhone(h.phone);
                            if (!doctorName.trim()) setDoctorName(h.directorName);
                          }}
                          className="rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 cursor-pointer"
                        >
                          {active ? 'Selected ✓' : 'Send Request'}
                        </button>
                        <a
                          href={sanitizeTelHref(h.phone)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/25"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          {h.phone}
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <h3 className="text-base font-semibold text-emerald-100 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              {t.callClinicHelpTitle}
            </h3>
            <p className="text-xs text-emerald-200/80 leading-relaxed">
              {t.callClinicHelpDesc}
            </p>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-emerald-200/85">{t.whatHelpNeeded}</span>
              <VoiceMicButton
                compact
                label={t.speakQuestion}
                onTranscript={(spoken) => setHelpNeed(spoken)}
                onError={(msg) => setClinicError(msg)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {HELP_TOPIC_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setHelpNeed(chip)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                    helpNeed === chip
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-50'
                      : 'border-emerald-500/25 bg-black/35 text-emerald-200/85 hover:bg-emerald-500/15'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={helpNeed}
              onChange={(e) => setHelpNeed(e.target.value)}
              placeholder="e.g. Fever, chest check, knee pain, or general checkup..."
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50"
            />
          </div>

          <div className="space-y-2.5 pt-2 border-t border-emerald-500/15 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-emerald-200/85">{t.cityInputLabel}</span>
              <VoiceMicButton
                compact
                label={t.speakToSearch}
                onTranscript={(spoken) => setAreaText(spoken)}
                onError={(msg) => setClinicError(msg)}
              />
            </div>
            <input
              type="text"
              value={areaText}
              onChange={(e) => setAreaText(e.target.value)}
              placeholder="City, town, or neighborhood..."
              className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-sm text-emerald-50"
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={searchingClinics}
                onClick={() => handleFindClinics(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
              >
                <MapPin className="w-4 h-4" />
                {locatingClinics
                  ? 'Checking Location...'
                  : searchingClinics
                    ? 'Finding Clinics...'
                    : t.findClinicsNearMe}
              </button>
              <button
                type="button"
                disabled={searchingClinics || !areaText.trim()}
                onClick={() => handleFindClinics(false)}
                className="rounded-xl border border-emerald-500/30 bg-black/40 px-4 py-2.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/15 cursor-pointer disabled:opacity-50"
              >
                {t.searchClinicsByArea}
              </button>
            </div>
          </div>

          {clinicError && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-xs text-amber-200">
              {clinicError}
            </div>
          )}

          {clinics.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-emerald-500/15 max-h-96 overflow-y-auto pr-1">
              {clinics.map((c, idx) => (
                <div
                  key={`${c.url}-${idx}`}
                  className="rounded-xl border border-emerald-500/25 bg-black/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-emerald-50 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="truncate">{c.name || 'Hospital / Clinic'}</span>
                    </p>
                    {c.address && (
                      <p className="text-xs text-emerald-200/75 leading-snug">{c.address}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 underline underline-offset-2"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {t.openInMaps}
                      </a>
                      <button
                        type="button"
                        onClick={() => handleSelectClinic(c)}
                        className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        {t.useThisClinic}
                      </button>
                    </div>
                  </div>

                  {/* Tap-to-Call Button at Side */}
                  <div className="shrink-0">
                    {c.phone ? (
                      <a
                        href={sanitizeTelHref(c.phone)}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-emerald-950 hover:bg-emerald-400 transition-colors shadow-sm"
                      >
                        <PhoneCall className="w-4 h-4 shrink-0" />
                        <span>
                          {t.tapToCall}: {c.phone}
                        </span>
                      </a>
                    ) : (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-black/50 px-3 py-2 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/15"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        View Number in Maps
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {clinicAdvice && (
            <div className="rounded-xl border border-emerald-500/15 bg-black/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-200">
                  Helpful Guidance & Clinic Details
                </span>
                <ReadAloudButton text={clinicAdvice} />
              </div>
              <p className="text-xs text-emerald-100/85 leading-relaxed whitespace-pre-line">
                {clinicAdvice}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Live Hospital Request Statuses (Real-Time Confirmation From Hospital) */}
      {hospitalRequests.length > 0 && (
        <div className="rounded-xl border border-cyan-500/25 bg-[#07110e]/90 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-cyan-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            Appointment Requests Sent to Hospitals ({hospitalRequests.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {hospitalRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-emerald-500/20 bg-black/40 p-3.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-emerald-50">{req.hospitalName}</p>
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
                    {req.status === 'accepted' ? 'Confirmed by Hospital' : req.status}
                  </span>
                </div>
                <p className="font-mono-tabular text-emerald-200/85">
                  {req.requestedDate} · {req.requestedTime} · {req.doctorName}
                </p>
                {req.hospitalNote && (
                  <p className="text-cyan-200/85">{req.hospitalNote}</p>
                )}
                {req.hospitalPhone && (
                  <a
                    href={sanitizeTelHref(req.hospitalPhone)}
                    className="inline-flex items-center gap-1 text-emerald-300 hover:underline pt-0.5"
                  >
                    <PhoneCall className="w-3 h-3" />
                    Call Hospital: {req.hospitalPhone}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Row: Upcoming Visits, Repeat Checkup Reminder, Past Visits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-emerald-400" />
            Upcoming Visits ({upcoming.length})
          </h3>
          {upcoming.length === 0 ? (
            <p className="text-xs text-emerald-300/60">No upcoming visits saved yet.</p>
          ) : (
            <div className="space-y-3">
              {upcoming.map((appt) => {
                const savedPhone = extractPhoneFromNotes(appt.notes);
                return (
                  <div
                    key={appt.id}
                    className="rounded-xl border border-emerald-500/15 bg-black/35 p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-emerald-50">{appt.doctorName}</p>
                        <p className="text-emerald-300/75">
                          {appt.specialty || 'Checkup'} · {appt.clinicName || 'Clinic'}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-emerald-200">
                        {appt.appointmentDate} {appt.appointmentTime}
                      </span>
                    </div>
                    {appt.reason && <p className="text-emerald-200/75">{appt.reason}</p>}
                    {savedPhone && (
                      <div>
                        <a
                          href={sanitizeTelHref(savedPhone)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30"
                        >
                          <PhoneCall className="w-3.5 h-3.5 text-emerald-400" />
                          {t.tapToCall}: {savedPhone}
                        </a>
                      </div>
                    )}
                    {rescheduleId === appt.id ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="date"
                          value={rescheduleDate}
                          onChange={(e) => setRescheduleDate(e.target.value)}
                          className="rounded-lg border border-emerald-500/25 bg-black/50 px-2.5 py-1 text-xs text-emerald-50"
                        />
                        <button
                          type="button"
                          onClick={() => handleRescheduleSave(appt.id)}
                          className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-emerald-950 cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRescheduleId(null)}
                          className="text-xs text-emerald-300/70 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateAppointment(profile.uid, appt.id, { status: 'completed' })
                          }
                          className="rounded-lg border border-emerald-500/25 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                        >
                          Mark Done
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRescheduleId(appt.id);
                            setRescheduleDate(appt.appointmentDate);
                          }}
                          className="rounded-lg border border-emerald-500/25 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                        >
                          Change Date
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateAppointment(profile.uid, appt.id, { status: 'cancelled' })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <XCircle className="w-3 h-3" />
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

        {/* Repeat Checkup Reminder */}
        <div className="lg:col-span-4 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-emerald-100 flex items-center gap-2">
            <Repeat className="w-4 h-4 text-emerald-400" />
            Repeat Checkup Reminder
          </h3>
          <form onSubmit={handleAddRecurring} className="grid grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              required
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="Checkup Name (e.g., 3-Month Blood Sugar Test)"
              className="col-span-2 rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <input
              type="text"
              value={recDoctor}
              onChange={(e) => setRecDoctor(e.target.value)}
              placeholder="Doctor or Clinic (Optional)"
              className="col-span-2 rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 text-emerald-50"
            />
            <label className="space-y-1">
              <span className="text-emerald-200/80">Every N Months</span>
              <input
                type="number"
                min={1}
                max={24}
                value={recInterval}
                onChange={(e) => setRecInterval(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
              />
            </label>
            <label className="space-y-1">
              <span className="text-emerald-200/80">Day of Month</span>
              <input
                type="number"
                min={1}
                max={31}
                value={recDay}
                onChange={(e) => setRecDay(e.target.value)}
                className="w-full rounded-lg border border-emerald-500/25 bg-black/40 px-3 py-2 font-mono-tabular text-emerald-50"
              />
            </label>
            <button
              type="submit"
              className="col-span-2 rounded-xl bg-emerald-500/20 border border-emerald-400/35 px-4 py-2 font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
            >
              Save Repeat Reminder
            </button>
          </form>

          {recurringSchedules.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-emerald-500/15">
              {recurringSchedules.map((sch) => (
                <div
                  key={sch.id}
                  className="rounded-lg border border-emerald-500/15 bg-black/30 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-emerald-50">{sch.title}</p>
                    <p className="text-emerald-300/70 font-mono-tabular">
                      Every {sch.intervalMonths} mo · Day {sch.dayOfMonth} · Next: {sch.nextDueDate}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRecurringSchedule(profile.uid, sch.id, !sch.active)}
                    className="rounded-lg border border-emerald-500/25 px-2.5 py-1 text-[11px] text-emerald-200 hover:bg-emerald-500/15 cursor-pointer"
                  >
                    {sch.active ? 'Pause' : 'Resume'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Past Visits */}
        <div className="lg:col-span-3 rounded-xl border border-emerald-500/20 bg-[#07110e]/85 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-emerald-100">Past Visits ({past.length})</h3>
          {past.length === 0 ? (
            <p className="text-xs text-emerald-300/60">No past or cancelled visits.</p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto">
              {past.map((appt) => (
                <div
                  key={appt.id}
                  className="rounded-lg border border-emerald-500/15 bg-black/30 p-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-50 truncate">{appt.doctorName}</p>
                    <p className="text-emerald-300/65 truncate">
                      {appt.appointmentDate} · {appt.reason || appt.specialty || 'Checkup'}
                    </p>
                  </div>
                  <span
                    className={`capitalize font-medium shrink-0 ${
                      appt.status === 'completed' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {appt.status}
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
