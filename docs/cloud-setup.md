# Cloud accounts setup (Firebase)

Accounts are optional for parents. Until the Firebase values below are set in
Vercel, the app runs exactly as before: everything stays on the device and the
"Account" tab is hidden.

What you get once it's set up: sign-in with Google, email link and (later) Apple;
cloud backup; sync between a parent's devices; inviting a partner with a code;
account deletion inside the app. Photos stay on the device.

## 1. Create the Firebase project (about 15 minutes)

1. Go to <https://console.firebase.google.com> → **Add project**. Name it e.g. `teimali`.
   Google Analytics: **off** (the privacy policy promises no analytics).
2. **Build → Firestore Database → Create database**
   - Edition: Standard.
   - Location: **`me-west1` (Tel Aviv)**. This can never be changed later, and the
     privacy policy says the data is stored in Tel Aviv.
   - Start in **production mode**.
3. **Firestore → Rules**: replace everything with the contents of `firestore.rules`
   from this repo and click **Publish**.
4. **Build → Authentication → Get started → Sign-in method**:
   - **Google**: enable, set the public-facing name to "טעימלי" and a support email.
   - **Email/Password**: enable, and inside it also enable **Email link (passwordless sign-in)**.
   - Apple: see step 4 below (later).
5. **Authentication → Settings → Authorized domains**: add
   - `first-food-gamma.vercel.app` (and your own domain when you have one)
   - preview domains you want to test on, e.g. `first-food-git-phase-4-accounts-menibig-6376s-projects.vercel.app`
6. **Authentication → Templates → Email address sign-in**: set the language to Hebrew.
7. **Project settings (gear) → General → Your apps → Web app (`</>`)**: register an app
   named `teimali-web` (no Firebase Hosting). Copy the `firebaseConfig` values.

## 2. Put the values in Vercel

Vercel → project `first-food` → Settings → Environment Variables (Production and Preview):

| Name | From `firebaseConfig` |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (e.g. `teimali.firebaseapp.com`) |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_APP_ID` | `appId` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |

These values are public by design (they end up in the web page); the security
rules are what protect the data. Redeploy after adding them. You can also send
them to Claude and ask to set them for you.

## 3. Check it works

1. Open the app → Profile → **Account** → tick the consent box → **Sign in with Google**.
2. Log a taste, then open the app on a second device with the same account: the taste appears.
3. **Invite partner** → send the code → on the partner's phone: sign in → enter the code.
4. Firebase console → Firestore → `families/…/profiles` shows one document per baby.

## 4. Sign in with Apple (before the App Store release)

Needed because Apple requires it in iPhone apps that offer Google sign-in.
Requires an Apple Developer account ($99/year).

1. Apple Developer → Certificates, IDs & Profiles: create an App ID with
   "Sign in with Apple", a **Services ID** (e.g. `com.teimali.web`), and a **Key**
   with Sign in with Apple enabled.
2. In the Services ID, add the domain `<project>.firebaseapp.com` and the return URL
   `https://<project>.firebaseapp.com/__/auth/handler`.
3. Firebase → Authentication → Sign-in method → **Apple**: enable and fill in the
   Services ID, Team ID, Key ID and private key.
4. Vercel: set `VITE_AUTH_APPLE=true` and redeploy.

## 5. Costs and limits

The free Spark plan does not pause and covers a lot: 50,000 monthly active users
for sign-in, 1 GiB of Firestore data, 50,000 document reads and 20,000 writes per
day. The app stores one document per baby, so a family uses a handful of reads
per app open and one write per change. If the daily quota runs out, sync pauses
until the next day (the app keeps working on the device). Move to the Blaze
(pay-as-you-go) plan before a public launch and set a budget alert.

## 6. Local development with emulators

```bash
# Terminal 1 (needs Java 21)
npm run emulators
# Terminal 2: .env.local with VITE_FIREBASE_EMULATORS=true and any non-empty
# VITE_FIREBASE_API_KEY / AUTH_DOMAIN / APP_ID, VITE_FIREBASE_PROJECT_ID=demo-teimali
npm run dev
```

Security-rules tests: `npm run test:rules` (starts the Firestore emulator, runs
`rules-tests/`, stops it). CI runs them on every pull request.

## 7. Before public release

- An Israeli privacy lawyer should review `public/privacy.html` and `public/terms.html`
  and fill in the `[bracketed]` placeholders (operator name, contact email, city).
- Consider whether a privacy officer and a database registration are needed at your scale.
- Optional hardening: Firebase **App Check** (reCAPTCHA Enterprise on web, App Attest /
  Play Integrity in the native apps).
- Optional: point `VITE_FIREBASE_AUTH_DOMAIN` at your own domain with a `/__/auth/*` rewrite
  to `<project>.firebaseapp.com` for smoother sign-in in iPhone home-screen web apps.
