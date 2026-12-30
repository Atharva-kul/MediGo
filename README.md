# MediGo

Biometric-secured, user-isolated reminder notification tracker built with **FastAPI + Supabase PostgreSQL** and an **Expo Dev Client (React Native)** mobile app inspired by Nothing Phone OS.

> **Scope:** Tracks notification responses only (`pending`, `acknowledged`, `dismissed`). Does not infer medicine usage or offer medical advice.

---

## Architecture Overview

| Layer | Stack | Key Responsibilities |
| --- | --- | --- |
| **Mobile App** (`frontend/`) | Expo SDK 58 Dev Client, React Native 0.88, TypeScript | Nothing OS-inspired white UI, 3-step staged sign-up, mandatory biometric login gate, user-locked Home dashboard |
| **Fingerprint / Keystore** | `@sbaiahmed1/react-native-biometrics` (`1.0.0`) | Hardware-backed `EC256` keypair in Android Keystore / iOS Secure Enclave; signs single-use server nonces |
| **Face Verification** | `react-native-vision-camera` (`5.2.5` + Nitro) + `@iriscan/biometric-sdk-react-native` (`0.4.0`) | On-device Left → Center → Right head direction + liveness & comparison behind swappable `FaceVerifier` adapter |
| **Token Storage** | `expo-secure-store` | Encrypted on-device storage for JWT access/refresh tokens |
| **Backend API** (`backend/`) | FastAPI, SQLAlchemy 2.0, `psycopg` v3, `slowapi` | Staged UUID signup, atomic commit, JWT access/refresh rotation, strict per-user UUID authorization |
| **Database** | Supabase PostgreSQL | `users`, 1-to-1 `user_biometrics` (AES-256-GCM encrypted face vault), `pending_registrations`, `auth_challenges`, `refresh_tokens` |
| **Password & Crypto** | Argon2id (`argon2-cffi`), AES-256-GCM (`cryptography`), PyJWT | Zero hardcoded secrets; AAD-bound biometric encryption at rest |

---

## Folder Structure

```text
MediGo/
├── backend/
│   ├── .env.example                 # Safe environment template (no secrets)
│   ├── .gitignore                   # Ignores .env, venv/, __pycache__
│   ├── Dockerfile                   # Production container build
│   ├── requirements.txt
│   ├── run_server.ps1
│   ├── app/
│   │   ├── main.py                  # FastAPI factory, CORS, lifespan DB init, rate limiter
│   │   ├── core/
│   │   │   ├── config.py            # Pydantic BaseSettings (safe SUPABASE_API encoding + SSL)
│   │   │   ├── limiter.py           # slowapi rate limiter
│   │   │   └── security.py          # Argon2id, AES-256-GCM, EC256/RSA signature verify, JWT
│   │   ├── db/
│   │   │   ├── base.py              # DeclarativeBase + TimestampMixin
│   │   │   ├── session.py           # SQLAlchemy engine & get_db
│   │   │   └── schema.sql           # Reference DDL for Supabase SQL Editor
│   │   ├── models/
│   │   │   ├── user.py              # User (UUID, username no-spaces, email, Argon2id hash)
│   │   │   └── auth.py              # UserBiometric (1:1), PendingRegistration, AuthChallenge, RefreshToken
│   │   ├── schemas/                 # Pydantic v2 request/response schemas
│   │   ├── services/                # Auth & user business logic
│   │   └── api/
│   │       ├── deps.py              # Enrollment, pre-biometric, and verified JWT guards
│   │       └── v1/endpoints/        # health, auth, users
│   └── tests/
│       └── test_users_unit.py
└── frontend/
    ├── app.json                     # Expo config, permissions, biometrics plugin, newArchEnabled
    ├── eas.json                     # EAS Build profiles (development, preview, production)
    ├── .env.example                 # EXPO_PUBLIC_API_URL template
    ├── App.tsx                      # AuthGate root navigator
    └── src/
        ├── config/env.ts
        ├── context/AuthContext.tsx  # Finite auth state machine
        ├── services/
        │   ├── authApi.ts           # Typed FastAPI client
        │   ├── tokenStorage.ts      # expo-secure-store wrapper
        │   ├── fingerprintService.ts# @sbaiahmed1/react-native-biometrics wrapper
        │   └── faceService.ts       # Swappable Iriscan FaceVerifier adapter
        ├── screens/
        │   ├── AuthScreen.tsx       # Login / Sign Up Step 1
        │   ├── FaceEnrollScreen.tsx # Step 2: Left -> Center -> Right
        │   ├── FingerprintEnrollScreen.tsx # Step 3: EC256 bind + atomic commit
        │   ├── BiometricGateScreen.tsx     # Mandatory post-login Fingerprint OR Face
        │   └── HomeScreen.tsx       # Protected UUID-locked dashboard
        └── components/              # Nothing OS-inspired white UI components
```

---

## How to Initialize & Run

### 1. Clone the Repository

```bash
git clone https://github.com/Atharva-kul/MediGo.git
cd MediGo
```

---

### 2. Initialize & Start the Backend (FastAPI + Supabase PostgreSQL)

#### A. Create Python Virtual Environment & Install Dependencies
On **Windows (PowerShell)**:
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```
On **macOS / Linux**:
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

#### B. Configure Environment Variables
Copy the template to `.env` (never commit `.env`):
```powershell
Copy-Item .env.example .env
```
Fill in the required values in `backend/.env`:
- `SUPABASE_API`: Your Supabase PostgreSQL Session Pooler URI (Dashboard → **Connect** → Session pooler). Special characters in the password are safely URL-encoded automatically.
- `JWT_SECRET_KEY`: Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"`
- `JWT_REFRESH_SECRET_KEY`: Generate a second distinct random secret with the same command.
- `BIOMETRIC_ENCRYPTION_KEY`: Generate with `python -c "import base64, secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"`

#### C. Start the Backend Server
The database tables (`users`, `user_biometrics`, `pending_registrations`, `auth_challenges`, `refresh_tokens`) are automatically verified/created on startup (or you can run `backend/app/db/schema.sql` manually in Supabase SQL Editor).

```powershell
# Windows helper
.\backend\run_server.ps1

# Or manually inside backend/ with venv activated
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
Check health & docs:
- Health ping: `http://127.0.0.1:8000/api/v1/health`
- Swagger UI: `http://127.0.0.1:8000/docs`

Run unit tests:
```powershell
.\backend\venv\Scripts\python.exe -m pytest backend\tests -v
```

---

### 3. Initialize & Run the Mobile App (Expo Dev Client)

> **Why Expo Go will NOT work:** `@sbaiahmed1/react-native-biometrics`, `react-native-vision-camera`, and `@iriscan/biometric-sdk-react-native` include custom native Kotlin/Swift code. You must build an **Expo Development Client** APK once, install it on your phone, and then connect it to Metro.

#### A. Install JS Dependencies
```bash
cd frontend
npm install
```

#### B. Set the Backend URL
Copy `frontend/.env.example` to `frontend/.env` and set `EXPO_PUBLIC_API_URL`:
- **Physical phone on same Wi-Fi:** `http://<YOUR_PC_LAN_IP>:8000` (find IP with `ipconfig` on Windows)
- **Android Emulator:** `http://10.0.2.2:8000`
- **Deployed Backend:** `https://your-medigo-api.onrender.com`

#### C. Option 1 — Build Without Android Studio (Recommended: EAS Cloud Build)
If you do **not** have Android Studio installed locally, build the development client APK in Expo's cloud and install it directly on your Android phone:
```bash
# 1. Install EAS CLI once globally
npm install -g eas-cli

# 2. Log in to your Expo account
eas login

# 3. Link/configure project (first time only, if prompted)
eas build:configure

# 4. Build the Android Development Client APK in the cloud
eas build --profile development --platform android
```
When the build finishes, scan the QR code (or open the download link) on your Android phone to install the **MediGo** dev client APK.

Then start the JS bundler locally:
```bash
npx expo start --dev-client
```
Open the installed **MediGo** app on your phone and connect to the Metro server URL.

#### D. Option 2 — Build Locally (Requires Android Studio + Android SDK)
If you install Android Studio later with a physical Android phone connected via USB debugging (or an emulator running):
```bash
cd frontend
npx expo prebuild --platform android
npx expo run:android
```

---

## Authentication Flow Summary

1. **Sign Up (Staged — Atomic Commit Only at Step 3)**
   - **Step 1 (`POST /api/v1/auth/register/init`):** Enter `username` (**no spaces**), `email` (any valid email), and `password` (min 8 chars). Assigns a UUID in `pending_registrations` (**not committed to `users` yet**).
   - **Step 2 (`POST /api/v1/auth/register/face`):** Accept consent and capture **Left → Center → Right** poses with liveness check. Encrypted with **AES-256-GCM**.
   - **Step 3 (`POST /api/v1/auth/register/commit`):** Register fingerprint via `@sbaiahmed1/react-native-biometrics` (`EC256` Android Keystore keypair) and sign the server challenge nonce. Backend verifies signature and atomically creates `users` + 1-to-1 `user_biometrics`, returning JWT access + refresh tokens.
2. **Sign In (Mandatory Biometric Gate)**
   - **Password check (`POST /api/v1/auth/login`):** Returns a restricted pre-biometric JWT (`biometric_verified: false`; protected API routes return `403`).
   - **Biometric unlock (`POST /api/v1/auth/biometric/verify`):** Complete **ONE** mandatory check — **either Fingerprint OR Face Live Scan** — to receive the full JWT (`biometric_verified: true`).
3. **User Isolation:** All protected endpoints verify `current_user.id == user_id` (`403 Forbidden` otherwise).

---

## Licensing Note

The `@iriscan/biometric-sdk-react-native` JavaScript wrapper is **MIT-licensed**, while its underlying native biometric SDK is **GPL-3.0**. All Iriscan calls are isolated in `frontend/src/services/faceService.ts` so the provider can be swapped cleanly if needed for proprietary distribution.
