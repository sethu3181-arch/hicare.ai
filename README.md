# HealthCare AI

**An integrated Personal Health Command Centre and Hospital/Clinic Partner Portal** connecting patients, wearable health telemetry, AI-assisted report insights, nutrition & BMI planning, medication adherence, emergency response, and verified clinical workflows in real time.

- **Live Demo:** [HealthCare AI Web App](https://ais-pre-z2wrrvtzryieyfesqrhhgs-930183664912.asia-northeast1.run.app)

---

## Key Features

### 1. Patient Command Centre
- **3D Health Core & Live Dashboard:** Interactive Three.js central health core with real-time summaries across wearable vitals, categorized lab reports, prescriptions, upcoming appointments, and outstanding medical bills.
- **Categorized Medical Reports & "Ask About This" Voice Assistant:** Upload lab reports and scans automatically organized by category (`Blood Tests`, `Haemoglobin`, `Sugar Tests`, `Lipid Profile`, `Thyroid Tests`, `Scans and X-rays`, `Prescriptions`, `General Checkups`). Each uploaded report supports an **Ask About This** explanation highlighting what looks healthy, what needs attention, and spoken voice read-aloud.
- **Personalized BMI & Nutrition Planner:** Calculates BMI and builds tailored food, exercise, and lifestyle plans matched to dietary preferences and available daily time.
- **Smartwatch & Vital Telemetry:** Connects wearable metrics (heart rate, resting HR, SpO₂, sleep, steps, blood pressure) with out-of-range detection and trend charts.
- **Verified Hospital Search & Appointment Requests:** Search verified hospitals and clinics, request appointments with preferred doctor/date/time, view real-time confirmation from clinics, or tap direct click-to-call clinic numbers when unsure which doctor to consult.
- **Medicine Schedules & Audible Reminders:** Tracks active/past prescriptions with audible dose reminders, 5-minute missed-dose escalation, and adherence logs.
- **Bills, Receipts & Running Balance:** Receive hospital bills and payment receipts directly in-app with automatic partial-payment deduction and remaining balance tracking.
- **Regional Emergency Assistance:** One-tap emergency dispatch view supporting regional emergency numbers (such as `108`/`112` in India, `911` in the US, and international presets) alongside GPS location & medical summary sharing.
- **Multilingual & Voice-Enabled:** Full voice dictation search and multilingual UI support.

### 2. Hospital & Clinic Partner Portal
- **Facility Verification:** Clinics and hospitals submit registration details, license/registration number, medical director, phone, city/address, specialties, and optional certificate proof for automated verification before appearing in patient search.
- **Scoped 4-Tab Clinical Workspace:** Once signed into Clinic Mode, staff see an uncluttered workspace focused on:
  1. **Appointment Requests** — View patient name, phone, requested date/time, reason, and accept/update requests.
  2. **Upload Test Files** — Select a patient and upload categorized lab reports directly into that patient's matching report folder.
  3. **Payments & Bills** — Issue itemized bills, record payments/receipts, and automatically deduct remaining dues for the selected patient.
  4. **Selected User History** — Review visits, categorized reports, and billing history strictly for the selected patient.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, Lucide Icons
- **Backend:** Node.js, Express (`server.ts`)
- **Database & Auth:** Firebase Authentication (Google Sign-In) & Cloud Firestore with strict ownership and two-party security rules
- **AI Capabilities:** Server-side `@google/genai` integration for medical document analysis, nutrition/BMI planning, conversational Q&A, and clinic verification

---

## Local Development

### Prerequisites
- Node.js 20+
- A configured Firebase project (`firebase-applet-config.json` & `firestore.rules`)
- A server-side `GEMINI_API_KEY`

### Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```

3. **Run the development server (Express + Vite on port 3000):**
   ```bash
   npm run dev
   ```

4. **Type-check & build for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

---

## Security & Data Isolation

- **Patient Vault Isolation:** Patient profiles, vitals, prescriptions, medication logs, and personal reports are scoped strictly to the authenticated owner (`request.auth.uid == uid`).
- **Two-Party Clinic Sharing:** Verified hospitals and patients share data strictly through scoped appointment requests, clinical report dispatches, and billing records accessible only to the patient UID and clinic owner UID involved.
- **Server-Side AI Keys:** All generative AI calls run behind authenticated Express `/api/*` routes; API keys are never exposed to the browser bundle.
