import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AuthenticatedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }
  const idToken = header.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.uid = decoded.uid;
    req.userEmail = decoded.email;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function handleGeminiError(res: Response, err: unknown, fallbackMessage: string): void {
  const message = err instanceof Error ? err.message : String(err);
  console.error('Gemini API Error:', message);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      error: 'Gemini API key is missing or invalid. Please check your key in Settings > Secrets.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    res.status(429).json({
      error: 'AI quota limit reached. Please retry shortly or check your API plan.',
    });
    return;
  }
  res.status(500).json({ error: `${fallbackMessage}: ${message}` });
}

const REPORT_CATEGORIES = [
  'Blood Tests',
  'Haemoglobin',
  'Sugar Tests',
  'Lipid Profile',
  'Thyroid Tests',
  'Scans and X-rays',
  'Prescriptions',
  'General Checkups',
  'Other Reports',
] as const;

const CLINICAL_SYSTEM_GUARDRAILS = `
You are HealthCare AI, a calm, friendly personal health helper designed to be clear and easy for older adults to read.
Communication style:
- Use simple, warm, everyday words instead of heavy medical jargon. If a medical term is needed (like Haemoglobin or Blood Oxygen), explain it gently in plain everyday language.
- Keep sentences short, clear, and reassuring.
Strict medical safety rules:
1. NEVER diagnose a medical condition or present AI suggestions as a confirmed diagnosis. Clearly distinguish general health information, possible concerns, and confirmed doctor diagnoses.
2. NEVER prescribe medicine, recommend starting/stopping a drug, or change doses. If a previous doctor prescription exists, remind the person that their doctor gave it before and advise checking with their doctor or pharmacist first.
3. NEVER invent missing test numbers, normal ranges, or watch readings. If something is missing, clearly say what is missing.
4. Always keep the person's age, health conditions, food/medicine allergies, and past records in mind.
5. For urgent symptoms (chest pain, hard time breathing, sudden weakness, oxygen below 90%, very fast resting heart beat), clearly advise getting emergency medical help right away.
`;

function buildLanguageInstruction(language?: string): string {
  const cleanLang = typeof language === 'string' && language.trim() ? language.trim() : 'English';
  return `${CLINICAL_SYSTEM_GUARDRAILS}
Language requirement: Write ALL human-readable explanations, summaries, food names/advice, and follow-up guidance in ${cleanLang} using normal, simple everyday words that an elderly person can read comfortably.`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'healthcare-ai' });
  });

  app.get('/api/wearables/connectors', requireFirebaseAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      connectors: [
        {
          provider: 'web_bluetooth_hr',
          name: 'Bluetooth Heart Rate Sensor (Live BLE)',
          manufacturer: 'Standard GATT Heart Rate Service (0x180D)',
          browserDirect: true,
          supportedMetrics: ['heart_rate'],
          configurationRequired:
            'Requires a browser supporting Web Bluetooth (Chrome/Edge on desktop or Android) and a compatible BLE chest strap or broadcast-capable smartwatch.',
        },
        {
          provider: 'google_health_connect',
          name: 'Google Health Connect',
          manufacturer: 'Android / Wear OS / Pixel Watch / Galaxy Watch',
          browserDirect: false,
          supportedMetrics: [
            'heart_rate',
            'resting_heart_rate',
            'spo2',
            'steps',
            'calories',
            'sleep_duration',
            'sleep_quality',
            'exercise_duration',
          ],
          configurationRequired:
            'Browser apps cannot read Android Health Connect directly. Sync via the Android Health Connect companion bridge or import your Health Connect JSON/CSV export.',
        },
        {
          provider: 'apple_healthkit',
          name: 'Apple HealthKit',
          manufacturer: 'Apple Watch / iOS Health',
          browserDirect: false,
          supportedMetrics: [
            'heart_rate',
            'resting_heart_rate',
            'spo2',
            'steps',
            'calories',
            'sleep_duration',
            'sleep_quality',
            'exercise_duration',
            'ecg_summary',
          ],
          configurationRequired:
            'HealthKit is native to iOS. Export your Health data (export.xml / CSV) from the Apple Health app or pair the iOS HealthKit companion bridge.',
        },
        {
          provider: 'fitbit_web_api',
          name: 'Fitbit Web API',
          manufacturer: 'Fitbit / Google',
          browserDirect: false,
          supportedMetrics: [
            'heart_rate',
            'resting_heart_rate',
            'spo2',
            'steps',
            'calories',
            'sleep_duration',
            'exercise_duration',
          ],
          configurationRequired:
            'Requires FITBIT_CLIENT_ID and FITBIT_CLIENT_SECRET OAuth 2.0 credentials configured in server environment variables, or import Fitbit JSON/CSV export.',
        },
        {
          provider: 'garmin_connect',
          name: 'Garmin Health API',
          manufacturer: 'Garmin',
          browserDirect: false,
          supportedMetrics: [
            'heart_rate',
            'resting_heart_rate',
            'spo2',
            'steps',
            'calories',
            'sleep_duration',
            'exercise_duration',
          ],
          configurationRequired:
            'Requires Garmin Consumer Key/Secret partner approval, or import your Garmin Connect CSV/JSON activity and wellness export.',
        },
        {
          provider: 'withings',
          name: 'Withings Health Mate',
          manufacturer: 'Withings',
          browserDirect: false,
          supportedMetrics: [
            'heart_rate',
            'spo2',
            'steps',
            'sleep_duration',
            'blood_pressure_systolic',
            'blood_pressure_diastolic',
            'ecg_summary',
          ],
          configurationRequired:
            'Requires Withings OAuth 2.0 application credentials, or import Withings CSV health export.',
        },
      ],
    });
  });

  app.post('/api/wearables/parse-export', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { rawText, fileName, sourceName, patientContext } = req.body as {
        rawText?: string;
        fileName?: string;
        sourceName?: string;
        patientContext?: Record<string, unknown>;
      };

      if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 5) {
        res.status(400).json({ error: 'Please provide a non-empty wearable CSV, JSON, or XML export.' });
        return;
      }

      const clipped = rawText.slice(0, 60000);
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${CLINICAL_SYSTEM_GUARDRAILS}
Parse genuine timestamped physiological measurements from the uploaded wearable export file.
NEVER invent or extrapolate readings that are not literally present in the file.
Evaluate each extracted reading against age-appropriate reference ranges and activity state ('resting', 'active', 'sleeping', 'unknown').`,
        input: `Patient context: ${JSON.stringify(patientContext ?? {})}
Source device: ${sourceName ?? 'Wearable Export'}
File name: ${fileName ?? 'export'}
Export content:
${clipped}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              supportedMetricsDetected: { type: 'array', items: { type: 'string' } },
              measurements: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    metricType: {
                      type: 'string',
                      enum: [
                        'heart_rate',
                        'resting_heart_rate',
                        'spo2',
                        'steps',
                        'calories',
                        'sleep_duration',
                        'sleep_quality',
                        'exercise_duration',
                        'ecg_summary',
                        'blood_pressure_systolic',
                        'blood_pressure_diastolic',
                      ],
                    },
                    value: { type: 'number' },
                    unit: { type: 'string' },
                    activityState: {
                      type: 'string',
                      enum: ['resting', 'active', 'sleeping', 'unknown'],
                    },
                    rangeStatus: {
                      type: 'string',
                      enum: ['within_expected', 'outside_expected', 'requires_attention'],
                    },
                    rangeNote: { type: 'string' },
                    recordedAt: { type: 'string' },
                  },
                  required: ['metricType', 'value', 'unit', 'activityState', 'rangeStatus', 'recordedAt'],
                },
              },
              parsingNotes: { type: 'string' },
            },
            required: ['supportedMetricsDetected', 'measurements', 'parsingNotes'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to parse wearable export');
    }
  });

  app.post('/api/ai/analyze-report', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        fileBase64,
        mimeType,
        textContent,
        fileName,
        reportDate,
        patientContext,
        previousReports,
        existingPrescriptions,
        language,
      } = req.body as {
        fileBase64?: string;
        mimeType?: string;
        textContent?: string;
        fileName?: string;
        reportDate?: string;
        patientContext?: Record<string, unknown>;
        previousReports?: unknown[];
        existingPrescriptions?: unknown[];
        language?: string;
      };

      if (!fileBase64 && (!textContent || !textContent.trim())) {
        res.status(400).json({ error: 'Provide either an uploaded file (PDF/image) or report text.' });
        return;
      }

      const contentBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      if (fileBase64 && mimeType) {
        if (mimeType.startsWith('image/')) {
          contentBlocks.push({
            type: 'image',
            mime_type: mimeType,
            data: fileBase64,
          });
        } else if (mimeType === 'application/pdf') {
          contentBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: fileBase64,
          });
        }
      }

      contentBlocks.push({
        type: 'text',
        text: `Analyze this medical report or prescription thoroughly.
File name: ${fileName ?? 'Uploaded Report'}
Provided date hint: ${reportDate ?? 'Not specified'}
Patient Profile: ${JSON.stringify(patientContext ?? {})}
Previous Medical Reports (for trend comparison): ${JSON.stringify((previousReports ?? []).slice(0, 8))}
Existing Prescriptions on Record: ${JSON.stringify((existingPrescriptions ?? []).slice(0, 15))}
Additional text / pasted content:
${textContent ?? '(See attached document/image)'}

Instructions:
1. Extract exact medical values and the laboratory's stated reference ranges verbatim where visible. Never invent missing values or ranges.
2. Categorize into one of: ${REPORT_CATEGORIES.join(', ')}.
3. Explain findings in clear, empathetic plain English tailored to the patient's age, allergies, and medical history.
4. Compare with previous reports to note improvements, stability, or worsening trends.
5. If this document contains prescribed medications, populate extractedPrescriptions with name, dosage, frequency, duration, purpose, prescriber, date, and status ('active' | 'previous' | 'discontinued' | 'unknown').
6. For any abnormal nutritional markers (e.g. Haemoglobin, Iron, Ferritin, Vitamin B12, Vitamin D, Calcium, Blood Glucose), populate nutritionInsights considering allergies/conditions AND check existingPrescriptions: if a matching medication/supplement was previously prescribed by a doctor, note it in previousPrescriptionNote and instruct the patient to confirm with their doctor before restarting or changing it.`,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: buildLanguageInstruction(language),
        input: contentBlocks,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string', enum: [...REPORT_CATEGORIES] },
              labName: { type: 'string' },
              reportDate: { type: 'string' },
              extractedSummary: { type: 'string' },
              keyValues: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    value: { type: 'string' },
                    unit: { type: 'string' },
                    referenceRange: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['normal', 'low', 'high', 'critical', 'unknown'],
                    },
                  },
                  required: ['name', 'value', 'unit', 'referenceRange', 'status'],
                },
              },
              aiExplanation: { type: 'string' },
              trendComparison: { type: 'string' },
              followUpSuggestion: { type: 'string' },
              extractedPrescriptions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    medicineName: { type: 'string' },
                    dosage: { type: 'string' },
                    frequency: { type: 'string' },
                    duration: { type: 'string' },
                    prescribedFor: { type: 'string' },
                    prescribedBy: { type: 'string' },
                    prescribedDate: { type: 'string' },
                    prescriptionStatus: {
                      type: 'string',
                      enum: ['active', 'previous', 'discontinued', 'unknown'],
                    },
                    instructions: { type: 'string' },
                  },
                  required: ['medicineName', 'dosage', 'frequency', 'prescriptionStatus'],
                },
              },
              nutritionInsights: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    nutrientName: { type: 'string' },
                    latestValue: { type: 'string' },
                    referenceRange: { type: 'string' },
                    previousValue: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['normal', 'low', 'high', 'insufficient_data'],
                    },
                    recommendedFoods: { type: 'array', items: { type: 'string' } },
                    aiExplanation: { type: 'string' },
                    followUpSuggestion: { type: 'string' },
                    previousPrescriptionNote: { type: 'string' },
                  },
                  required: ['nutrientName', 'status', 'recommendedFoods', 'aiExplanation'],
                },
              },
            },
            required: [
              'title',
              'category',
              'reportDate',
              'extractedSummary',
              'keyValues',
              'aiExplanation',
              'trendComparison',
              'followUpSuggestion',
            ],
          },
        },
      });

      const analysis = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(analysis);
    } catch (err) {
      handleGeminiError(res, err, 'Medical report analysis failed');
    }
  });

  app.post('/api/ai/analyze-wearables', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { patientContext, measurements, language } = req.body as {
        patientContext?: Record<string, unknown>;
        measurements?: unknown[];
        language?: string;
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
Compare smartwatch readings against age-appropriate normal ranges, what the person was doing (resting/walking/sleeping), and device limits.
Never diagnose a disease from watch readings alone. Explain simply if a number happened just once or keeps repeating.`,
        input: `Patient Profile: ${JSON.stringify(patientContext ?? {})}
Recent Measurements (chronological): ${JSON.stringify((measurements ?? []).slice(0, 60))}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallStatus: {
                type: 'string',
                enum: ['within_expected', 'outside_expected', 'requires_attention', 'insufficient_data'],
              },
              headline: { type: 'string' },
              trendSummary: { type: 'string' },
              findings: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    metricType: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['within_expected', 'outside_expected', 'requires_attention'],
                    },
                    patternType: {
                      type: 'string',
                      enum: ['one_time_reading', 'repeated_pattern', 'baseline_stable'],
                    },
                    plainEnglishExplanation: { type: 'string' },
                    nextSteps: { type: 'string' },
                  },
                  required: ['metricType', 'status', 'patternType', 'plainEnglishExplanation', 'nextSteps'],
                },
              },
            },
            required: ['overallStatus', 'headline', 'trendSummary', 'findings'],
          },
        },
      });

      const result = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(result);
    } catch (err) {
      handleGeminiError(res, err, 'Wearable trend analysis failed');
    }
  });

  app.post('/api/ai/nutrition-refresh', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { patientContext, reports, prescriptions, language } = req.body as {
        patientContext?: Record<string, unknown>;
        reports?: unknown[];
        prescriptions?: unknown[];
        language?: string;
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
Give personalized food advice based strictly on the person's test reports, allergies, health conditions, and past doctor prescriptions.
Never prescribe pills or change doses. Always mention matching doctor prescriptions found on file and remind them to check with their doctor first.`,
        input: `Patient Profile: ${JSON.stringify(patientContext ?? {})}
Medical Reports: ${JSON.stringify((reports ?? []).slice(0, 12))}
Prescriptions: ${JSON.stringify((prescriptions ?? []).slice(0, 20))}

Analyze Haemoglobin, Iron/Ferritin, Vitamin B12, Vitamin D, Calcium, Blood Glucose, or any other nutrients present in reports. If a nutrient has no data in reports, mark status as 'insufficient_data' or focus on documented markers.`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              weeklyGuidanceSummary: { type: 'string' },
              plans: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    nutrientName: { type: 'string' },
                    latestValue: { type: 'string' },
                    referenceRange: { type: 'string' },
                    previousValue: { type: 'string' },
                    status: {
                      type: 'string',
                      enum: ['normal', 'low', 'high', 'insufficient_data'],
                    },
                    recommendedFoods: { type: 'array', items: { type: 'string' } },
                    aiExplanation: { type: 'string' },
                    followUpSuggestion: { type: 'string' },
                    previousPrescriptionNote: { type: 'string' },
                  },
                  required: ['nutrientName', 'status', 'recommendedFoods', 'aiExplanation'],
                },
              },
            },
            required: ['weeklyGuidanceSummary', 'plans'],
          },
        },
      });

      const result = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(result);
    } catch (err) {
      handleGeminiError(res, err, 'Nutrition analysis failed');
    }
  });

  app.post('/api/ai/agent', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { message, conversationHistory, patientContext, language } = req.body as {
        message?: string;
        conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
        patientContext?: Record<string, unknown>;
        language?: string;
      };

      if (!message || !message.trim()) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const historyText = (conversationHistory ?? [])
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Patient' : 'HealthCare AI'}: ${m.content}`)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
You can see the person's profile (age, allergies, health issues, past surgeries), watch readings, uploaded test reports, doctor prescriptions, daily medicines, doctor visits, and food guide.
Look across all these records together and answer in warm, plain, easy-to-understand language for older adults.
Mention specific dates, numbers, and past medicines from their records when available.
If they ask about a home drink or remedy (like coconut water for low blood count/haemoglobin), explain gently that it helps with hydration but does not fix low blood count on its own.`,
        input: `Integrated Patient Context:
${JSON.stringify(patientContext ?? {})}

Recent Conversation:
${historyText}

Current Patient Question:
${message}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: { type: 'string' },
              sourcesUsed: { type: 'array', items: { type: 'string' } },
              suggestedFollowUp: { type: 'string' },
              alertLevel: { type: 'string', enum: ['none', 'info', 'attention', 'urgent'] },
            },
            required: ['reply', 'sourcesUsed', 'alertLevel'],
          },
        },
      });

      const result = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(result);
    } catch (err) {
      handleGeminiError(res, err, 'AI Health Agent failed');
    }
  });

  app.post('/api/ai/emergency-hospitals', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { symptoms, latitude, longitude, locationText, patientContext, language, mode } = req.body as {
        symptoms?: string;
        latitude?: number;
        longitude?: number;
        locationText?: string;
        patientContext?: Record<string, unknown>;
        language?: string;
        mode?: 'emergency' | 'clinic';
      };

      const isClinicMode = mode === 'clinic';
      const hasCoords = typeof latitude === 'number' && typeof longitude === 'number';
      const mapsTool = hasCoords
        ? ({ type: 'google_maps', latitude, longitude } as const)
        : ({ type: 'google_maps' } as const);

      const promptLocation = hasCoords
        ? `near coordinates (${latitude}, ${longitude})`
        : locationText
          ? `near ${locationText}`
          : 'in the user area';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
${isClinicMode
  ? 'Help an older adult who may not know which doctor or specialist to visit. Suggest in 1-2 simple sentences what kind of doctor or clinic to ask for, then list nearby clinics, general physicians, or hospitals from Google Maps.'
  : 'Give calm, clear urgent safety steps first. Never claim that an ambulance or hospital has already been called. List nearby hospitals and urgent care clinics from Google Maps.'}
NEVER invent or guess a phone number. Only write a phone number if Google Maps returns a real phone number for that place; otherwise write "Not listed".
For each place found, include a line formatted clearly like:
- Place Name | Phone: <phone number from Google Maps or Not listed> | Address: <address or Not listed>`,
        input: isClinicMode
          ? `Health need or concern: ${symptoms || 'General checkup — unsure which doctor to see'}
Find nearby general clinics, primary care centers, and hospitals ${promptLocation}. Include each place's real phone number and street address from Google Maps if available.
Patient medical context: ${JSON.stringify(patientContext ?? {})}`
          : `Patient symptoms: ${symptoms || 'Unspecified medical emergency'}
Find the closest emergency hospitals and urgent clinics ${promptLocation}. Include each hospital's real phone number and street address from Google Maps if available.
Patient medical context (for triage awareness): ${JSON.stringify(patientContext ?? {})}`,
        tools: [mapsTool],
        store: false,
      });

      interface PlaceEntry {
        name?: string;
        url: string;
        phone?: string;
        address?: string;
        reviewSnippets?: unknown[];
      }

      const placesByUrl = new Map<string, PlaceEntry>();
      const readOptionalString = (obj: unknown, keys: string[]): string | undefined => {
        if (!obj || typeof obj !== 'object') return undefined;
        const rec = obj as Record<string, unknown>;
        for (const k of keys) {
          const v = rec[k];
          if (typeof v === 'string' && v.trim()) return v.trim();
        }
        return undefined;
      };

      for (const step of interaction.steps ?? []) {
        if (step.type === 'google_maps_result') {
          for (const resultItem of step.result ?? []) {
            for (const place of resultItem.places ?? []) {
              if (place.url) {
                placesByUrl.set(place.url, {
                  name: place.name,
                  url: place.url,
                  phone: readOptionalString(place, [
                    'phone',
                    'phone_number',
                    'formatted_phone_number',
                    'international_phone_number',
                    'national_phone_number',
                  ]),
                  address: readOptionalString(place, [
                    'address',
                    'formatted_address',
                    'short_address',
                  ]),
                  reviewSnippets: place.review_snippets,
                });
              }
            }
          }
        } else if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'place_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.name,
                    url: ann.url,
                    phone: readOptionalString(ann, [
                      'phone',
                      'phone_number',
                      'formatted_phone_number',
                      'international_phone_number',
                    ]),
                    address: readOptionalString(ann, ['address', 'formatted_address']),
                    reviewSnippets: ann.review_snippets,
                  });
                } else if (ann.type === 'url_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.title,
                    url: ann.url,
                  });
                }
              }
            }
          }
        }
      }

      // Match real phone numbers & addresses explicitly stated in Gemini's grounded output_text to places
      const outputText = interaction.output_text ?? '';
      const lines = outputText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const isRealPhone = (raw: string): boolean => {
        const cleaned = raw.trim();
        if (!cleaned || /not\s*listed|unavailable|unknown|n\/a|none/i.test(cleaned)) return false;
        const digits = cleaned.replace(/\D/g, '');
        return digits.length >= 7 && digits.length <= 15;
      };

      const places = Array.from(placesByUrl.values()).map((place) => {
        if (place.phone && place.address) return place;
        const normalizedName = (place.name || '').toLowerCase().trim();
        if (!normalizedName) return place;
        const shortTokens = normalizedName
          .split(/\s+/)
          .filter((w) => w.length >= 4)
          .slice(0, 3);

        for (let i = 0; i < lines.length; i += 1) {
          const chunk = [lines[i], lines[i + 1] ?? '', lines[i + 2] ?? ''].join(' ');
          const lowerChunk = chunk.toLowerCase();
          const nameMatched =
            lowerChunk.includes(normalizedName) ||
            (shortTokens.length >= 2 && shortTokens.every((tok) => lowerChunk.includes(tok)));
          if (!nameMatched) continue;

          let extractedPhone = place.phone;
          if (!extractedPhone) {
            const phoneLabelMatch = chunk.match(/(?:phone|tel|call|contact)\s*[:\-]?\s*([+\d][\d\s\-().]{5,}\d)/i);
            const fallbackPhoneMatch = chunk.match(/(\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4})/);
            const candidate = phoneLabelMatch?.[1] || fallbackPhoneMatch?.[1];
            if (candidate && isRealPhone(candidate)) {
              extractedPhone = candidate.trim();
            }
          }

          let extractedAddress = place.address;
          if (!extractedAddress) {
            const addrMatch = chunk.match(/address\s*[:\-]\s*([^|\n]+)/i);
            if (addrMatch?.[1] && !/not\s*listed|unavailable|n\/a/i.test(addrMatch[1])) {
              extractedAddress = addrMatch[1].trim();
            }
          }

          if (extractedPhone || extractedAddress) {
            return {
              ...place,
              phone: extractedPhone,
              address: extractedAddress,
            };
          }
        }
        return place;
      });

      res.json({
        guidanceMarkdown: outputText,
        hospitals: places,
      });
    } catch (err) {
      handleGeminiError(res, err, 'Failed to locate nearby emergency hospitals');
    }
  });

  // --- Hospital Direct Billing & Payment Receipt Portal ---
  interface OpenBillSummary {
    billId: string;
    hospitalBillRef?: string;
    hospitalName: string;
    serviceDescription: string;
    billDate: string;
    amount: number;
    amountPaid: number;
    remainingAmount: number;
    currency: string;
  }

  interface HospitalDispatchItem {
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
    createdAt: string;
  }

  interface UserBillingMailbox {
    openBills: OpenBillSummary[];
    pendingDispatches: HospitalDispatchItem[];
  }

  const BILLING_INBOX_FILE = '/tmp/healthcare-hospital-inbox.json';
  const loadBillingStore = (): Record<string, UserBillingMailbox> => {
    try {
      if (fs.existsSync(BILLING_INBOX_FILE)) {
        return JSON.parse(fs.readFileSync(BILLING_INBOX_FILE, 'utf-8')) as Record<
          string,
          UserBillingMailbox
        >;
      }
    } catch {
      // Ignore corrupt cache and start fresh
    }
    return {};
  };
  const billingStore: Record<string, UserBillingMailbox> = loadBillingStore();
  const persistBillingStore = () => {
    try {
      fs.writeFileSync(BILLING_INBOX_FILE, JSON.stringify(billingStore), 'utf-8');
    } catch (err) {
      console.error('Failed to persist hospital billing store:', err);
    }
  };

  const PORTAL_SIGNING_KEY =
    process.env.HOSPITAL_PORTAL_SECRET ||
    crypto
      .createHash('sha256')
      .update(`${process.env.GEMINI_API_KEY || ''}:${firebaseConfig.projectId}:hospital-portal-v1`)
      .digest('hex');

  const signHospitalToken = (payload: { uid: string; patientId: string; patientName: string }): string => {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
    const sig = crypto.createHmac('sha256', PORTAL_SIGNING_KEY).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  };

  const verifyHospitalToken = (
    token: string,
  ): { uid: string; patientId: string; patientName: string } | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', PORTAL_SIGNING_KEY)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
        uid?: string;
        patientId?: string;
        patientName?: string;
      };
      if (!parsed.uid || !parsed.patientId) return null;
      return {
        uid: parsed.uid,
        patientId: parsed.patientId,
        patientName: parsed.patientName || 'Patient',
      };
    } catch {
      return null;
    }
  };

  const getMailbox = (uid: string): UserBillingMailbox => {
    if (!billingStore[uid]) {
      billingStore[uid] = { openBills: [], pendingDispatches: [] };
    }
    return billingStore[uid];
  };

  app.get('/api/bills/hospital-link', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const uid = req.uid!;
    const patientId = String(req.query.patientId || 'PATIENT').slice(0, 32);
    const patientName = String(req.query.patientName || 'Patient').slice(0, 120);
    const token = signHospitalToken({ uid, patientId, patientName });
    res.json({ token });
  });

  app.post('/api/bills/sync-open-summary', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const uid = req.uid!;
    const { openBills } = req.body as { openBills?: OpenBillSummary[] };
    const box = getMailbox(uid);
    box.openBills = Array.isArray(openBills) ? openBills.slice(0, 40) : [];
    persistBillingStore();
    res.json({ ok: true });
  });

  app.get('/api/bills/hospital-inbox', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const box = getMailbox(req.uid!);
    res.json({ items: box.pendingDispatches });
  });

  app.post('/api/bills/hospital-inbox/ack', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
    const { ids } = req.body as { ids?: string[] };
    const box = getMailbox(req.uid!);
    const ackSet = new Set(Array.isArray(ids) ? ids : []);
    box.pendingDispatches = box.pendingDispatches.filter((item) => !ackSet.has(item.id));
    persistBillingStore();
    res.json({ ok: true, remaining: box.pendingDispatches.length });
  });

  app.get('/api/hospital-portal/info', (req: Request, res: Response) => {
    const token = String(req.query.token || '');
    const verified = verifyHospitalToken(token);
    if (!verified) {
      res.status(403).json({ error: 'Invalid or expired hospital billing link.' });
      return;
    }
    const box = getMailbox(verified.uid);
    res.json({
      patientId: verified.patientId,
      patientName: verified.patientName,
      openBills: box.openBills,
    });
  });

  app.post('/api/hospital-portal/send', (req: Request, res: Response) => {
    const {
      token,
      kind,
      hospitalName,
      serviceDescription,
      billDate,
      amount,
      paidAmount,
      receiptNumber,
      hospitalBillRef,
      targetBillId,
      currency,
    } = req.body as {
      token?: string;
      kind?: 'bill' | 'receipt';
      hospitalName?: string;
      serviceDescription?: string;
      billDate?: string;
      amount?: number;
      paidAmount?: number;
      receiptNumber?: string;
      hospitalBillRef?: string;
      targetBillId?: string;
      currency?: string;
    };

    const verified = verifyHospitalToken(String(token || ''));
    if (!verified) {
      res.status(403).json({ error: 'Invalid or expired hospital billing link.' });
      return;
    }

    const cleanKind: 'bill' | 'receipt' = kind === 'receipt' ? 'receipt' : 'bill';
    const cleanHospital = String(hospitalName || '').trim().slice(0, 160);
    const cleanDate = String(billDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 32);
    const cleanCurrency = String(currency || 'USD').trim().slice(0, 8);
    const cleanRef = hospitalBillRef ? String(hospitalBillRef).trim().slice(0, 80) : undefined;
    const cleanReceipt = receiptNumber
      ? String(receiptNumber).trim().slice(0, 64)
      : cleanKind === 'receipt' || (Number(paidAmount) || 0) > 0
        ? `RCP-${Date.now().toString().slice(-6)}`
        : undefined;

    if (cleanKind === 'bill') {
      const total = Number(amount);
      const paid = Math.max(0, Math.min(total || 0, Number(paidAmount) || 0));
      if (!cleanHospital || !String(serviceDescription || '').trim() || !Number.isFinite(total) || total <= 0) {
        res.status(400).json({ error: 'Hospital name, service description, and positive bill amount are required.' });
        return;
      }
      const box = getMailbox(verified.uid);
      const item: HospitalDispatchItem = {
        id: `hdisp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        kind: 'bill',
        hospitalName: cleanHospital,
        serviceDescription: String(serviceDescription).trim().slice(0, 300),
        billDate: cleanDate,
        amount: Number(total.toFixed(2)),
        paidAmount: Number(paid.toFixed(2)),
        receiptNumber: cleanReceipt,
        hospitalBillRef: cleanRef || `INV-${Date.now().toString().slice(-5)}`,
        currency: cleanCurrency,
        createdAt: new Date().toISOString(),
      };
      box.pendingDispatches.push(item);
      persistBillingStore();
      res.json({ ok: true, dispatch: item });
      return;
    }

    // kind === 'receipt' (hospital sending a payment receipt to deduct from a bill)
    const payAmt = Number(paidAmount);
    if (!Number.isFinite(payAmt) || payAmt <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const box = getMailbox(verified.uid);
    const matchedOpen = box.openBills.find(
      (b) =>
        (targetBillId && b.billId === targetBillId) ||
        (cleanRef && b.hospitalBillRef && b.hospitalBillRef.toLowerCase() === cleanRef.toLowerCase()),
    );

    const resolvedHospital = cleanHospital || matchedOpen?.hospitalName || 'Hospital Billing';
    const item: HospitalDispatchItem = {
      id: `hdisp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      kind: 'receipt',
      hospitalName: resolvedHospital,
      serviceDescription: String(serviceDescription || matchedOpen?.serviceDescription || 'Payment Receipt').slice(0, 300),
      billDate: cleanDate,
      amount: matchedOpen?.amount ?? Number(payAmt.toFixed(2)),
      paidAmount: Number(payAmt.toFixed(2)),
      receiptNumber: cleanReceipt,
      hospitalBillRef: cleanRef || matchedOpen?.hospitalBillRef,
      targetBillId: targetBillId || matchedOpen?.billId,
      currency: matchedOpen?.currency || cleanCurrency,
      createdAt: new Date().toISOString(),
    };

    if (matchedOpen) {
      matchedOpen.amountPaid = Math.min(matchedOpen.amount, Number((matchedOpen.amountPaid + item.paidAmount).toFixed(2)));
      matchedOpen.remainingAmount = Math.max(0, Number((matchedOpen.amount - matchedOpen.amountPaid).toFixed(2)));
    }
    box.pendingDispatches.push(item);
    persistBillingStore();
    res.json({ ok: true, dispatch: item });
  });

  app.post('/api/ai/analyze-bill', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { fileDataBase64, mimeType, textContent, language } = req.body as {
        fileDataBase64?: string;
        mimeType?: string;
        textContent?: string;
        language?: string;
      };

      const parts: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [
        {
          type: 'text',
          text: `Read this hospital bill or payment receipt carefully and extract the billing numbers accurately.
If it is an unpaid or itemized hospital invoice/bill, set documentType = "bill".
If it is a payment receipt showing money paid toward a hospital bill, set documentType = "payment_receipt".
Never invent numbers that are not in the document; return 0 if an amount is not stated.
${textContent ? `\nDocument text:\n${textContent}` : ''}`,
        },
      ];

      if (fileDataBase64 && mimeType) {
        if (mimeType.startsWith('image/')) {
          parts.push({ type: 'image', data: fileDataBase64, mime_type: mimeType });
        } else {
          parts.push({ type: 'document', data: fileDataBase64, mime_type: mimeType });
        }
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
Extract hospital billing details cleanly and accurately for an older adult.`,
        input: parts,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentType: { type: 'string', enum: ['bill', 'payment_receipt'] },
              hospitalName: { type: 'string' },
              serviceDescription: { type: 'string' },
              billDate: { type: 'string' },
              totalAmount: { type: 'number' },
              paidAmount: { type: 'number' },
              receiptNumber: { type: 'string' },
              hospitalBillRef: { type: 'string' },
              summaryNote: { type: 'string' },
            },
            required: ['documentType', 'hospitalName', 'serviceDescription', 'billDate', 'totalAmount', 'paidAmount', 'summaryNote'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to read hospital bill or receipt');
    }
  });

  app.post('/api/ai/file-key-points', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { report, question, patientContext, language } = req.body as {
        report?: Record<string, unknown>;
        question?: string;
        patientContext?: Record<string, unknown>;
        language?: string;
      };

      if (!report) {
        res.status(400).json({ error: 'Report details are required.' });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
Your job is to explain ONLY the most important key points of an uploaded medical file in warm, very simple everyday words for an older adult.
Keep each bullet point short (1 simple sentence) so the person is not overwhelmed with long medical paragraphs.
Split clearly into:
1. "whatIsGood": normal test results, reassuring findings, or things moving in a good direction.
2. "whatNeedsCare": any low, high, or flagged values, or simple steps to check with a doctor or eat/care for.
3. "shortVoiceAnswer": a gentle, spoken-style 2-4 sentence summary answering the user's question (or summarizing the key points if no specific question was asked).`,
        input: `Patient Background: ${JSON.stringify(patientContext ?? {})}
Uploaded Report Details: ${JSON.stringify(report)}
Patient Question: ${question?.trim() || 'Explain only the key points: what is good and what needs to be taken care of.'}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              whatIsGood: { type: 'array', items: { type: 'string' } },
              whatNeedsCare: { type: 'array', items: { type: 'string' } },
              shortVoiceAnswer: { type: 'string' },
              suggestedDoctorQuestion: { type: 'string' },
            },
            required: ['whatIsGood', 'whatNeedsCare', 'shortVoiceAnswer'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to summarize key points');
    }
  });

  app.post('/api/ai/bmi-plan', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        bmi,
        bmiCategory,
        heightCm,
        weightKg,
        preferenceTypes,
        dailyMinutes,
        customPreference,
        patientContext,
        language,
      } = req.body as {
        bmi?: number;
        bmiCategory?: string;
        heightCm?: number;
        weightKg?: number;
        preferenceTypes?: string[];
        dailyMinutes?: string;
        customPreference?: string;
        patientContext?: Record<string, unknown>;
        language?: string;
      };

      if (!bmi || !heightCm || !weightKg) {
        res.status(400).json({ error: 'Height, weight, and BMI are required to create a personal plan.' });
        return;
      }

      const prefs = Array.isArray(preferenceTypes) && preferenceTypes.length > 0
        ? preferenceTypes.join(', ')
        : 'Gentle walking and simple balanced home food';
      const minutesBudget = dailyMinutes?.trim() || '15-20 mins';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `${buildLanguageInstruction(language)}
You are creating a safe, warm, realistic everyday health and movement plan for an older adult based on their Body Mass Index (BMI).
Important rules:
1. Keep exercises gentle, joint-safe, and strictly within the daily time budget the user can spend (${minutesBudget}). Never recommend strenuous, high-impact, or unsafe routines.
2. Respect their chosen activity/food preferences (${prefs}${customPreference ? `, extra note: ${customPreference}` : ''}).
3. Strictly avoid any foods listed in their allergies and adapt activities safely for their age, existing health conditions, and previous surgeries.
4. Never recommend crash diets, skipping meals, or weight-loss pills. Use kind, encouraging everyday words.
5. Make sure the dailySchedule steps add up realistically to their chosen daily time (${minutesBudget}).`,
        input: `Patient Details:
- Height: ${heightCm} cm
- Weight: ${weightKg} kg
- BMI: ${bmi} (${bmiCategory || 'calculated'})
- Patient Context (age, conditions, surgeries, allergies): ${JSON.stringify(patientContext ?? {})}
- Preferred Type of Plan / Activity / Food: ${prefs}
- Extra Preference / Request: ${customPreference?.trim() || 'None'}
- Time User Can Spend Daily: ${minutesBudget}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              statusHeadline: { type: 'string' },
              bmiAssessment: {
                type: 'string',
                enum: ['underweight', 'healthy', 'overweight', 'needs_care'],
              },
              whyItMatters: { type: 'string' },
              dailySchedule: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    timeOfDay: { type: 'string' },
                    activity: { type: 'string' },
                    duration: { type: 'string' },
                  },
                  required: ['timeOfDay', 'activity', 'duration'],
                },
              },
              simpleFoodTips: { type: 'array', items: { type: 'string' } },
              weeklyGoal: { type: 'string' },
              doctorCheckNote: { type: 'string' },
              voiceSummary: { type: 'string' },
            },
            required: [
              'statusHeadline',
              'bmiAssessment',
              'whyItMatters',
              'dailySchedule',
              'simpleFoodTips',
              'weeklyGoal',
              'doctorCheckNote',
              'voiceSummary',
            ],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to create BMI plan');
    }
  });

  app.post('/api/clinic/verify-hospital', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        hospitalName,
        facilityType,
        registrationNumber,
        directorName,
        phone,
        city,
        address,
        specialties,
        fileDataBase64,
        fileMimeType,
        proofNotes,
      } = req.body as {
        hospitalName?: string;
        facilityType?: string;
        registrationNumber?: string;
        directorName?: string;
        phone?: string;
        city?: string;
        address?: string;
        specialties?: string[];
        fileDataBase64?: string;
        fileMimeType?: string;
        proofNotes?: string;
      };

      const missingBasic: string[] = [];
      if (!hospitalName?.trim() || hospitalName.trim().length < 3) {
        missingBasic.push('Hospital or Clinic name must be at least 3 characters.');
      }
      if (!registrationNumber?.trim() || registrationNumber.trim().length < 4) {
        missingBasic.push('Official registration or medical license number is required.');
      }
      if (!directorName?.trim() || directorName.trim().length < 2) {
        missingBasic.push('Lead Doctor or Medical Director name is required.');
      }
      const digitsOnly = (phone || '').replace(/\D/g, '');
      if (digitsOnly.length < 7) {
        missingBasic.push('A valid reception phone number (at least 7 digits) is required so patients can call.');
      }
      if (!city?.trim() || !address?.trim() || address.trim().length < 5) {
        missingBasic.push('Full street address and city/neighborhood are required.');
      }
      if (!fileDataBase64 && (!proofNotes || proofNotes.trim().length < 5)) {
        missingBasic.push('Please upload your clinic registration certificate / letterhead OR enter verification details.');
      }

      if (missingBasic.length > 0) {
        res.json({
          verified: false,
          checksPassed: [],
          missingOrFlagged: missingBasic,
          verificationSummary: 'Verification paused because some required hospital details are missing.',
          suggestedSpecialties: specialties ?? [],
        });
        return;
      }

      const parts: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [
        {
          type: 'text',
          text: `Check all submitted hospital/clinic registration details to confirm whether this looks like a real, valid clinic, hospital, or diagnostic lab entry safe to list for patient appointments:
- Name: ${hospitalName}
- Facility Type: ${facilityType || 'Clinic'}
- Registration / License Number: ${registrationNumber}
- Lead Doctor / Director: ${directorName}
- Phone: ${phone}
- City: ${city}
- Address: ${address}
- Specialties: ${(specialties ?? []).join(', ') || 'General Medicine'}
- Supporting Proof Notes: ${proofNotes || 'See attached file if provided'}`,
        },
      ];

      if (fileDataBase64 && fileMimeType) {
        if (fileMimeType.startsWith('image/')) {
          parts.push({ type: 'image', mime_type: fileMimeType, data: fileDataBase64 });
        } else {
          parts.push({ type: 'document', mime_type: fileMimeType, data: fileDataBase64 });
        }
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        system_instruction: `You are a Healthcare Facility Verification Reviewer.
Verify whether the submitted details represent a valid clinic, hospital, or diagnostic lab (reject obvious spam, gibberish, test jokes, or non-medical businesses like pizza shops, OR mismatched documents if an uploaded document clearly belongs to an unrelated business).
If all required details are consistent and medical-looking, approve ("verified": true), list every check passed in "checksPassed", and provide a concise 1-2 sentence "verificationSummary".`,
        input: parts,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verified: { type: 'boolean' },
              checksPassed: { type: 'array', items: { type: 'string' } },
              missingOrFlagged: { type: 'array', items: { type: 'string' } },
              verificationSummary: { type: 'string' },
              suggestedSpecialties: { type: 'array', items: { type: 'string' } },
            },
            required: ['verified', 'checksPassed', 'missingOrFlagged', 'verificationSummary'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err, 'Failed to verify clinic details');
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`HealthCare AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HealthCare AI server:', err);
  process.exit(1);
});
