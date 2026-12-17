import type { MetricType, PatientProfile, RangeStatus } from '../types/health';

export interface RangeEvaluation {
  status: RangeStatus;
  expectedLabel: string;
  explanation: string;
}

export function evaluateMeasurementRange(
  metricType: MetricType,
  value: number,
  activityState: 'resting' | 'active' | 'sleeping' | 'unknown',
  profile?: PatientProfile | null,
): RangeEvaluation {
  const age = profile?.age ?? 35;
  const maxEstimatedHr = Math.max(120, 220 - age);
  const targetRestMin = profile?.targetRestingHrMin ?? 55;
  const targetRestMax = profile?.targetRestingHrMax ?? 95;

  switch (metricType) {
    case 'heart_rate': {
      if (activityState === 'active') {
        if (value > maxEstimatedHr || value < 45) {
          return {
            status: 'requires_attention',
            expectedLabel: `60–${maxEstimatedHr} BPM (active)`,
            explanation:
              'Heart rate during activity exceeds estimated age-adjusted threshold or dropped unusually low. Stop exertion and assess symptoms.',
          };
        }
        return {
          status: 'within_expected',
          expectedLabel: `60–${maxEstimatedHr} BPM (active)`,
          explanation: 'Heart rate aligns with expected active exertion range.',
        };
      }
      if (value < 45 || value > 120) {
        return {
          status: 'requires_attention',
          expectedLabel: `${targetRestMin}–${targetRestMax} BPM (resting)`,
          explanation:
            'Resting heart rate is significantly outside expected range. If accompanied by dizziness, chest pain, or breathlessness, seek medical evaluation.',
        };
      }
      if (value < targetRestMin || value > targetRestMax) {
        return {
          status: 'outside_expected',
          expectedLabel: `${targetRestMin}–${targetRestMax} BPM (resting)`,
          explanation:
            'Resting heart rate is mildly above or below your target baseline. Hydration, stress, caffeine, or recent activity can influence this.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: `${targetRestMin}–${targetRestMax} BPM`,
        explanation: 'Heart rate is within your expected resting range.',
      };
    }

    case 'resting_heart_rate': {
      if (value < 45 || value > 105) {
        return {
          status: 'requires_attention',
          expectedLabel: `${targetRestMin}–${targetRestMax} BPM`,
          explanation:
            'Resting heart rate baseline is notably outside expected adult thresholds. Discuss persistent elevation or drops with your doctor.',
        };
      }
      if (value < targetRestMin || value > targetRestMax) {
        return {
          status: 'outside_expected',
          expectedLabel: `${targetRestMin}–${targetRestMax} BPM`,
          explanation:
            'Resting heart rate sits slightly outside your personal baseline target.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: `${targetRestMin}–${targetRestMax} BPM`,
        explanation: 'Resting heart rate is within expected baseline.',
      };
    }

    case 'spo2': {
      if (value < 90) {
        return {
          status: 'requires_attention',
          expectedLabel: '95–100%',
          explanation:
            'SpO2 below 90% is dangerously low. Confirm sensor placement immediately; if accurate or if you feel short of breath, seek urgent medical care.',
        };
      }
      if (value < 95) {
        return {
          status: 'outside_expected',
          expectedLabel: '95–100%',
          explanation:
            'Blood oxygen saturation is slightly below the typical 95–100% range. Ensure a snug sensor fit on a warm finger/wrist and recheck, or consult a clinician if persistent.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: '95–100%',
        explanation: 'Blood oxygen saturation is within normal expected limits.',
      };
    }

    case 'sleep_duration': {
      if (value < 5) {
        return {
          status: 'outside_expected',
          expectedLabel: '7.0–9.0 hrs',
          explanation:
            'Short sleep duration under 5 hours can elevate resting heart rate and impair recovery.',
        };
      }
      if (value > 10.5) {
        return {
          status: 'outside_expected',
          expectedLabel: '7.0–9.0 hrs',
          explanation: 'Sleep duration was longer than typical 7–9 hour range.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: '7.0–9.0 hrs',
        explanation: 'Sleep duration aligns with restorative guidelines.',
      };
    }

    case 'steps': {
      if (value < 3000) {
        return {
          status: 'outside_expected',
          expectedLabel: '6,000–10,000 steps',
          explanation: 'Daily movement is lower than typical daily activity goal.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: '6,000–10,000 steps',
        explanation: 'Daily step count shows active mobility.',
      };
    }

    case 'blood_pressure_systolic': {
      if (value >= 160 || value < 85) {
        return {
          status: 'requires_attention',
          expectedLabel: '95–120 mmHg',
          explanation:
            'Systolic blood pressure reading requires medical attention. Rest for 5 minutes and verify; seek urgent care if symptomatic.',
        };
      }
      if (value >= 130 || value < 95) {
        return {
          status: 'outside_expected',
          expectedLabel: '95–120 mmHg',
          explanation: 'Systolic reading is outside optimal range. Track trends for clinician review.',
        };
      }
      return {
        status: 'within_expected',
        expectedLabel: '95–120 mmHg',
        explanation: 'Systolic pressure is within expected normal range.',
      };
    }

    default:
      return {
        status: 'within_expected',
        expectedLabel: 'Device reference',
        explanation: 'Measurement recorded with device timestamp.',
      };
  }
}

export function formatMetricLabel(metric: MetricType): string {
  const map: Record<MetricType, string> = {
    heart_rate: 'Heart Rate',
    resting_heart_rate: 'Resting HR',
    spo2: 'Blood Oxygen (SpO2)',
    steps: 'Daily Steps',
    calories: 'Calories Burned',
    sleep_duration: 'Sleep Duration',
    sleep_quality: 'Sleep Quality',
    exercise_duration: 'Exercise Duration',
    ecg_summary: 'ECG Summary',
    blood_pressure_systolic: 'Systolic BP',
    blood_pressure_diastolic: 'Diastolic BP',
  };
  return map[metric] ?? metric;
}

// Procedural Web Audio API gentle clinical reminder chime (zero external MP3 files)
let audioCtx: AudioContext | null = null;
export function playReminderChime(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.42);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.45);
    });
  } catch {
    // Audio playback blocked prior to user interaction
  }
}
