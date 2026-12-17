# HealthCare AI Security Specification

## 1. Data Invariants
1. **Strict Patient Isolation**: All clinical, wearable, billing, and PII documents live under `/patients/{uid}` and its subcollections, where `uid == request.auth.uid` and `request.auth.token.email_verified == true`. No cross-patient reads or writes are permitted.
2. **Master Gate**: Every subcollection write requires the parent `/patients/{uid}` profile document to exist.
3. **Immutable Identity & Audit Anchors**: `uid`, `patientId` (on profile), and `createdAt` cannot be modified after creation. `auditLogs`, `medicationLogs`, `healthMeasurements`, `nutritionPlans`, `emergencyRecords`, and `aiThreads` are append-only (no client updates).
4. **Temporal Integrity**: `createdAt` and `updatedAt` are strictly validated against `request.time`.
5. **Bounded Payloads**: All strings and arrays have explicit upper bounds to prevent resource exhaustion ("Denial of Wallet").

## 2. Dirty Dozen Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `GET /patients/userA`. Must return `PERMISSION_DENIED`.
2. **UID Spoofing on Create**: User A writes `/patients/userA/medicalReports/r1` with `uid: "userB"`. Must return `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User A creates `/patients/userA` with an unexpected `isAdmin: true` or `role: "doctor"` ghost field. Must return `PERMISSION_DENIED`.
4. **Unverified Email Write**: User A with `email_verified: false` attempts to create a medical report. Must return `PERMISSION_DENIED`.
5. **Invalid Document ID Poisoning**: User A writes to `/patients/userA/medicines/bad$id..slash` or >128-char ID. Must return `PERMISSION_DENIED`.
6. **Client-Forged Timestamp**: User A creates a health measurement with `createdAt` set to a past client timestamp instead of `request.time`. Must return `PERMISSION_DENIED`.
7. **Immutable Field Tampering**: User A updates `/patients/userA` changing `patientId` or `createdAt`. Must return `PERMISSION_DENIED`.
8. **Terminal State Bypass on Bill**: User A tries to update a `paid` bill back to `pending` or change `amount` after `paid`. Must return `PERMISSION_DENIED`.
9. **Array Flood**: User A submits `allergies` with 100 items or non-string element `[123]`. Must return `PERMISSION_DENIED`.
10. **Blanket List Query**: User B executes `list` on `/patients/userA/prescriptions`. Must return `PERMISSION_DENIED`.
11. **Audit Log Tampering**: User A attempts to `update` or `delete` `/patients/userA/auditLogs/log1`. Must return `PERMISSION_DENIED`.
12. **Oversized String Poisoning**: User A submits a 50KB string in `fullName`. Must return `PERMISSION_DENIED`.
