# Android and iPhone apps, Premium and the stores

This guide covers what you need to do outside the code: accounts, keys, store
listings and the testing period. Everything inside the app is already built.

**What is ready in the code (Phase 5)**

- Android and iPhone projects (`android/`, `ios/`), app ID `com.teimali.app`, name "טעימלי".
- Native daily reminders (they fire even when the app is closed).
- PDF reports for the doctor: a basic report (free) and a detailed one (Premium).
- Premium with a paywall, bought through Google Play / the App Store via RevenueCat.
- Automatic builds on GitHub: a test APK for Android phones on every pull request,
  a signed bundle for Google Play on demand.

**What is free and what is Premium**

| Free | Premium |
|---|---|
| One baby | More than one baby |
| Logging every food, with the safety card and a short serving tip | Full preparation guides for 12 advanced foods (potato, broccoli, cauliflower, peas, green beans, spinach, mango, papaya, peach, strawberry, orange, quinoa) |
| Full guides for stage-1 foods, all allergens, meat, fish and legumes | |
| Basic doctor report (PDF) | Detailed doctor report (PDF, with charts and a 30-day supplement view) |
| Up to 10 tasting photos (all babies together) | Unlimited photos |
| Every food on the list, all allergens with their warnings and safety notes | Adding your own foods that are not on the list |
| Growth: up to 5 measurements per baby with the latest WHO percentile, in the basic report too | Unlimited measurements, and growth charts with the WHO percentile curves (in the app and the detailed report) |
| | Cloud backup and partner sharing (arrives in the apps in Phase 5b; only the inviting parent needs Premium) |

Safety information is never behind the paywall. Nothing already saved is taken away: a
parent over the photo limit keeps every photo, and custom foods added earlier stay usable. The website shows Premium as locked
and sells nothing; purchases happen only in the apps.

---

## 1. Accounts you need

| Account | Cost | Needed for |
|---|---|---|
| Google Play Console, **personal** | US$25 once | Android |
| Apple Developer Program, individual | US$99 per year | iPhone |
| RevenueCat | Free up to US$2,500 a month in sales, then 1% | Premium in both apps |

For selling subscriptions both stores also need your bank and tax details:
Play Console → **Setup → Payments profile**, and App Store Connect →
**Business** (the Paid Applications agreement).

## 2. Google Play: start the 14-day test as early as possible

New personal Play accounts must run a **closed test with at least 12 testers who stay
opted in for 14 days in a row** before the app may go public. This is the longest
step, so start it as soon as the account is ready; Premium can be added during the test.

1. Create the app in Play Console: name "טעימלי", default language Hebrew, App, Free
   (the app is free to download; Premium is an in-app subscription).
2. Make the upload key and build the bundle (step 3), then upload it to
   **Testing → Closed testing** and also to **Internal testing** (internal is for you,
   with no review, and is where you test purchases quickly).
3. Testers: create an email list of at least 12 people (more is safer; people drop out)
   and send them the opt-in link. Ask them to open the app now and then during the
   14 days; Google looks at real use, not only at installs.
4. After 14 days: **Apply for production** and answer the questions about the test.

Until then, anyone can try the app with the test APK (see step 8).

## 3. The Android upload key (one time, about 10 minutes)

Google signs the published app; you sign each upload with an *upload key*.
The key is a file plus passwords that you keep. **Never commit it to the repo** (the
repo is public). Keep a copy somewhere safe, such as a password manager.

On any computer with Java (or Android Studio's terminal):

```bash
keytool -genkeypair -v -keystore teimali-upload.jks -alias teimali \
  -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 teimali-upload.jks > teimali-upload.b64   # on a Mac: base64 -i teimali-upload.jks -o teimali-upload.b64
```

In GitHub → the repo → **Settings → Secrets and variables → Actions → Secrets**, add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the contents of `teimali-upload.b64` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `teimali` |
| `ANDROID_KEY_PASSWORD` | the key password |

Then: **Actions → Android release → Run workflow**, enter the version (e.g. `1.0`).
When it finishes, download `teimali-release-aab-…` from the run's **Artifacts**,
unzip it and upload the `.aab` to Play Console. Each run gets a higher version code
automatically. The artifact is kept for 7 days.

## 4. Subscriptions in the stores

Use the same names in both stores so RevenueCat can match them.
Prices are your choice; a monthly plan plus a cheaper-per-month annual plan is the
usual pair (for example ₪14.90 a month and ₪99.90 a year).

**Google Play** (Play Console only lets you create subscriptions after a build that
includes billing has been uploaded, which step 3 does):

1. **Monetize → Products → Subscriptions → Create**: product ID `teimali_premium`, name "טעימלי Premium".
2. Base plan `monthly`: auto-renewing, every 1 month. Base plan `annual`: every 1 year. Activate both.
3. On each base plan **Add offer**: offer ID `trial-7d`, eligibility *New customer acquisition*,
   phase *Free trial*, 7 days. Activate.
4. **Setup → License testing**: add your own Google account, so test purchases are free.

**App Store Connect** (after step 6 creates the app):

1. **Monetization → Subscriptions**: subscription group "טעימלי Premium".
2. Products `teimali_premium_monthly` (1 month) and `teimali_premium_annual` (1 year), with Hebrew
   display names and descriptions.
3. On each: **Subscription Prices → Introductory Offers → Free**, duration **1 week**, new subscribers.
4. **Users and Access → Sandbox → Test Accounts**: add a tester for free test purchases.

## 5. RevenueCat (about 20 minutes)

1. Sign up at <https://app.revenuecat.com> and create a project "TeimaLI".
2. **Apps → add Google Play app**, package `com.teimali.app`, and follow RevenueCat's guide for the
   service account credentials (this lets RevenueCat check purchases with Google).
3. **Apps → add App Store app**, bundle ID `com.teimali.app`, and follow its guide for the
   In-App Purchase key from App Store Connect.
4. **Product catalog → Entitlements → New**: identifier exactly **`premium`**. Attach all four products.
5. **Offerings**: the `default` offering (mark it *Current*) with two packages:
   *Monthly* (`$rc_monthly`) → the two monthly products, *Annual* (`$rc_annual`) → the two annual products.
   The paywall reads prices, the trial and the savings from here, so nothing is hard-coded.
6. **API keys**: copy the two *public* app-specific keys (they start with `goog_` and `appl_`).
   In GitHub → **Settings → Secrets and variables → Actions → Variables**, add
   `VITE_REVENUECAT_ANDROID_KEY` and `VITE_REVENUECAT_IOS_KEY`. These keys are meant to be
   inside the app, so variables (not secrets) are fine. Then run a new build.

Test a purchase from a build installed through the **Internal testing** track (Play) or
TestFlight (Apple); a sideloaded APK cannot buy. Test subscriptions renew every few
minutes, so you can watch a whole trial and renewal in under an hour.

## 6. Apple (iPhone)

1. Join the Apple Developer Program as an individual (your name appears as the seller).
2. **Certificates, Identifiers & Profiles → Identifiers**: App ID `com.teimali.app`
   (In-App Purchase is included). App Store Connect → **Apps → New App**: iOS, name "טעימלי",
   primary language Hebrew, bundle ID `com.teimali.app`, SKU `teimali`.
3. The first release is iPhone-only (it still runs on iPads, in iPhone size), so only
   iPhone screenshots are needed.
4. Building for the App Store needs signing. On a Mac with a current Xcode (the GitHub check uses Xcode 26.6):
   `npm run cap:ios`, then in Xcode select the team, **Product → Archive → Distribute → TestFlight**.
   Without a Mac this can run on GitHub's Mac machines with an App Store Connect API key; that
   is part of Phase 5b.

The GitHub "Native builds" check already compiles the iPhone app on every pull request,
so code problems show up before you open Xcode.

## 7. Store forms and listings

**Google Play → Policy → App content**

| Form | Answer |
|---|---|
| Privacy policy | `https://first-food-gamma.vercel.app/privacy.html` |
| App access | All functionality is available without special access |
| Ads | No ads |
| Content rating | Answer the questionnaire; no violence, no user chat, has digital purchases |
| Target audience | **18 and over only.** The app is for parents. Choosing younger ages brings in the Families policy. |
| Health apps | Mark *Nutrition and weight management* (the app tracks a baby's foods). In-app disclaimers already say it does not replace a doctor. |
| Data safety | See below |
| Financial features, government, news | None |

**Data safety (current app build, no accounts in the apps yet)**: the diary, photos and
reminders stay on the phone, so they are not "collected". With Premium turned on,
RevenueCat receives **purchase history** and an **app user ID** (under *Device or other IDs*),
for *App functionality*, encrypted in transit, not shared, not used for ads.
When accounts arrive in the apps (Phase 5b) this form is updated: email and name,
the baby's diary (health info), and an account-deletion web link.

**Apple privacy label**: no tracking. *Purchases → Purchase history* and
*Identifiers → User ID*, linked to the user, for app functionality (from RevenueCat).
Check RevenueCat's privacy page for the current list before submitting.

**Listing text (Hebrew)**

- App name: טעימלי
- Apple subtitle (30 characters max): יומן מאכלים ראשונים לתינוק
- Google short description (80 max): יומן טעימות לתינוק: מאכלים ראשונים, אלרגנים, תזכורות ודו״ח לרופא
- Apple keywords (100 max): תינוק,מוצקים,טעימות,אלרגנים,BLW,האכלה,מזון לתינוק,בוטנים,ביצה,תזונה,יומן,מחית
- Full description:

> טעימלי עוזרת לעקוב אחרי המאכלים הראשונים של התינוק — בפשטות, בעברית, עם מידע המבוסס
> על המלצות משרד הבריאות בישראל.
>
> • רישום טעימה בשתי לחיצות: מה נאכל, כמה, ואיך הגיב/ה
> • מעקב אחרי חשיפה מוקדמת לאלרגנים העיקריים, ותזכורת במסך הבית כשהגיע הזמן לחשיפה נוספת
> • כרטיס בטיחות לכל מאכל: סכנת חנק, צורת הגשה לפי גיל, ומה לשים לב
> • מדריכי הכנה והגשה מפורטים
> • תזכורת יומית בשעה שבחרתם, וסימון יומי של ויטמין D וברזל
> • דו״ח PDF מסודר לרופא/ת הילדים או לאחות בטיפת חלב
> • תמונות מהטעימות, יומן לפי תאריכים, וגיבוי לקובץ
>
> הנתונים נשמרים במכשיר שלך. אין פרסומות.
>
> טעימלי Premium: יותר מתינוק אחד, מדריכים מלאים למאכלים מתקדמים, דו״ח מפורט לרופא,
> תמונות ללא הגבלה והוספת מאכלים משלכם.
> שבוע ניסיון חינם, ואפשר לבטל בכל עת בהגדרות החנות.
>
> המידע באפליקציה הוא כללי ואינו מחליף ייעוץ רפואי. בכל שאלה או תגובה חריגה יש לפנות
> לרופא/ת הילדים, ובמקרה חירום להתקשר 101.

Before submitting, have the dietitian review this text along with the app content, and
fill in the bracketed placeholders in `public/privacy.html` and `public/terms.html`.

**Graphics**: the 1024×1024 icon is `assets/icon-only.png`. Google also needs a 512×512
icon, a 1024×500 feature graphic and at least two phone screenshots; Apple needs iPhone
6.9-inch screenshots. These come with the store-listing work in Phase 5b, after your
food photos are in.

## 8. Trying the app on a phone today

**Android**: open the latest pull request on GitHub → **Checks → Native builds → Summary**,
download `teimali-debug-apk`, unzip, copy `app-debug.apk` to the phone and open it
(allow "install unknown apps" when asked). Everything works except buying Premium.

**iPhone**: needs the Apple account and TestFlight (step 6).

To try Premium features without buying anything, set the variable
`VITE_PREMIUM_PREVIEW=true` (GitHub variable for the apps, or a Vercel **Preview**
environment variable for the website). Never set it for Production.

## 9. Building on your own computer (optional)

Needs Node 24, Android Studio (Android) and a current Xcode (iPhone).

```bash
npm ci
npm run cap:android   # builds the web app, syncs it, opens Android Studio
npm run cap:ios       # same for Xcode
npm run cap:assets    # only if you change the icon or splash in assets/
```
