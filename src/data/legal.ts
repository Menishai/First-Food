/** Bump when the disclaimer wording changes in a way users must re-accept. */
export const DISCLAIMER_VERSION = '2026-12';
export const DISCLAIMER_STORAGE_KEY = 'teimaliDisclaimerAccepted';

export const MEDICAL_DISCLAIMER_TITLE = 'טעימלי הוא יומן ומדריך כללי — לא ייעוץ רפואי';

export const MEDICAL_DISCLAIMER_TEXT =
  'המידע באפליקציה כללי ומבוסס על הנחיות ציבוריות, ואינו מחליף ייעוץ, אבחון או טיפול רפואי. ' +
  'לפני שינוי בתזונת התינוק, ובכל שאלה על אלרגיה, תגובה או מצב בריאותי, פנו לרופא הילדים או לאחות טיפת חלב. ' +
  'במקרה חירום חייגו 101.';

export const REPORT_DISCLAIMER_TEXT =
  'הדו"ח מבוסס על דיווחי ההורים באפליקציה בלבד ואינו אבחנה רפואית. סטטוס "3 טעימות ללא תגובה" משקף את מה שתועד, ואינו אישור לסבילות.';

export const hasAcceptedDisclaimer = (): boolean => {
  try {
    return localStorage.getItem(DISCLAIMER_STORAGE_KEY) === DISCLAIMER_VERSION;
  } catch {
    return false;
  }
};

export const recordDisclaimerAccepted = (): void => {
  try {
    localStorage.setItem(DISCLAIMER_STORAGE_KEY, DISCLAIMER_VERSION);
  } catch {
    // Storage can be unavailable (private mode); acceptance then lasts for this session only.
  }
};

/** Privacy policy and terms (public pages, also linked from the store listings). */
export const PRIVACY_POLICY_VERSION = '2026-12';
export const PRIVACY_POLICY_URL = '/privacy.html';
export const TERMS_URL = '/terms.html';

/** Public website: hosts the privacy policy and terms the stores link to. */
export const PUBLIC_SITE_URL = 'https://first-food-gamma.vercel.app';

/**
 * Link to a legal page. Inside the phone apps the page opens from the public
 * site in the system browser, so the app itself never navigates away.
 */
export const legalUrl = (path: string, native: boolean): string => (native ? `${PUBLIC_SITE_URL}${path}` : path);
