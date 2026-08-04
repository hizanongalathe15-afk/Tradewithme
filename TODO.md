# QR Login Implementation — Task Tracker

## Goal
Make QR login work in the standard direction:
- **PC/laptop auth page** → shows a **QR code** (not a camera scanner).
- **Phone auth page** → shows the **QR scanner**.
- To sign in on the PC, the user uses their **logged-in phone in Settings** to scan the PC's QR and approve → PC gets signed in (with success shown).
- **Settings** gets **two** ways: a **scanner** (scan PC QR + approve) AND a **QR display** (show own QR).

## Steps
- [x] 1. Backend — add `POST /api/auth/qr/session` (PC login QR creator) + return host info in status + allow phone to approve.
- [x] 2. API client — add `createLoginQr()` method (`src/lib/api.ts`).
- [x] 3. `QrAuth.tsx` — add `QrLoginHost` (PC shows QR + polls) and `QrScanApprove` (phone scanner + approve button).
- [x] 4. `AuthPage.tsx` — device-aware QR (desktop) vs scanner (phone) with a toggle.
- [x] 5. `QrModal.tsx` — add two tabs: "Scan" (phone scans PC QR) and "Show QR".
- [x] 6. Verify build + tests.

## Follow-up
- [x] Run `npx vitest run src/lib/qr.test.tsx`
- [x] Run `npm run build`
