import type { LanguageCode } from './i18n';

export type EmergencyRegionCode = 'IN' | 'US' | 'UK' | 'EU';

export interface EmergencyRegionPreset {
  code: EmergencyRegionCode;
  shortName: string;
  label: string;
  primaryNumber: string;
  primaryLabel: string;
  secondaryNumber?: string;
  secondaryLabel?: string;
}

export const EMERGENCY_REGION_PRESETS: EmergencyRegionPreset[] = [
  {
    code: 'IN',
    shortName: 'India (108)',
    label: 'India — 108 Ambulance & 112 Emergency',
    primaryNumber: '108',
    primaryLabel: 'Call 108 (Ambulance)',
    secondaryNumber: '112',
    secondaryLabel: 'Call 112 (Emergency)',
  },
  {
    code: 'US',
    shortName: 'USA / Canada (911)',
    label: 'USA & Canada — 911 Emergency',
    primaryNumber: '911',
    primaryLabel: 'Call 911 (Emergency)',
  },
  {
    code: 'UK',
    shortName: 'UK (999)',
    label: 'United Kingdom — 999 / 112',
    primaryNumber: '999',
    primaryLabel: 'Call 999 (Emergency)',
    secondaryNumber: '112',
    secondaryLabel: 'Call 112',
  },
  {
    code: 'EU',
    shortName: 'Europe / Global (112)',
    label: 'Europe & International — 112',
    primaryNumber: '112',
    primaryLabel: 'Call 112 (Emergency)',
  },
];

const REGION_STORAGE_KEY = 'healthcare_emergency_region';
const CUSTOM_NUMBER_KEY = 'healthcare_emergency_custom_number';

export function detectDefaultEmergencyRegion(lang: LanguageCode): EmergencyRegionCode {
  try {
    const saved = localStorage.getItem(REGION_STORAGE_KEY) as EmergencyRegionCode | null;
    if (saved && EMERGENCY_REGION_PRESETS.some((p) => p.code === saved)) {
      return saved;
    }
    if (lang === 'hi' || lang === 'ta' || lang === 'te') {
      return 'IN';
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') {
      return 'IN';
    }
  } catch {
    // Ignore storage or timezone access errors
  }
  return 'US';
}

export function saveEmergencyRegion(code: EmergencyRegionCode): void {
  try {
    localStorage.setItem(REGION_STORAGE_KEY, code);
    window.dispatchEvent(new CustomEvent('healthcare-emergency-change'));
  } catch {
    // Ignore storage errors
  }
}

export function getSavedCustomEmergencyNumber(): string {
  try {
    return localStorage.getItem(CUSTOM_NUMBER_KEY) || '';
  } catch {
    return '';
  }
}

export function saveCustomEmergencyNumber(num: string): void {
  try {
    const cleaned = num.replace(/[^\d+]/g, '');
    if (cleaned) {
      localStorage.setItem(CUSTOM_NUMBER_KEY, cleaned);
    } else {
      localStorage.removeItem(CUSTOM_NUMBER_KEY);
    }
    window.dispatchEvent(new CustomEvent('healthcare-emergency-change'));
  } catch {
    // Ignore storage errors
  }
}

export function getEmergencyPreset(code: EmergencyRegionCode): EmergencyRegionPreset {
  return EMERGENCY_REGION_PRESETS.find((p) => p.code === code) ?? EMERGENCY_REGION_PRESETS[0];
}
