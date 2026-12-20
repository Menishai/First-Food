export type StageNumber = 1 | 2 | 3;

export interface StageDefinition {
  id: StageNumber;
  label: string;
  ageBadge: string;
  shortAge: string;
  title: string;
  description: string;
}

export const STAGES_CONFIG: Record<StageNumber, StageDefinition> = {
  1: {
    id: 1,
    label: 'שלב 1',
    ageBadge: '6+ חודשים',
    shortAge: '6+ חודשים',
    title: 'חשיפה ראשונית ומחיות חלקות',
    description:
      'ירקות ופירות רכים מאודים וטחונים למרקם חלק, דייסות דלילות, הודו ועדשים כתומות, יוגורט טבעי וגבינה לבנה ללא סוכר, ואלרגנים ראשוניים: ביצה מבושלת, דג, במבה מושרית וטחינה מדוללת.',
  },
  2: {
    id: 2,
    label: 'שלב 2',
    ageBadge: '7–8 חודשים',
    shortAge: '7–8 חודשים',
    title: 'התקדמות במרקמים ואלרגנים',
    description:
      'מעבר למרקם מעוך/גס יותר, שילוב עוף, בקר, סלמון, טופו, פסטה רכה ואגוזי עץ — כל אגוז בנפרד, טחון דק או כחמאה מדוללת.',
  },
  3: {
    id: 3,
    label: 'שלב 3',
    ageBadge: '9–12 חודשים',
    shortAge: '9–12 חודשים',
    title: 'אוכל אצבעות וארוחות משפחה',
    description:
      'קוביות רכות לאימון אחיזת פינצטה, 3–4 ארוחות ביום ומעבר הדרגתי לארוחות משפחתיות. חלב פרה כמשקה — מגיל שנה בלבד.',
  },
};

export interface DevelopmentalMilestone {
  id: string;
  title: string;
  label: string;
  desc: string;
  minAge: number;
  maxAge: number;
  recommendedStage: 0 | StageNumber;
}

export const DEVELOPMENTAL_MILESTONES: DevelopmentalMilestone[] = [
  {
    id: 'pre-solids',
    title: '0–4 חודשים',
    label: 'הנקה / תמ"ל בלבד',
    desc: 'בשלב זה התזונה מבוססת על הנקה או תמ"ל בלבד. אין לתת מזון מוצק, מים או חלב פרה. התכוננו לסימני מוכנות לקראת גיל חצי שנה (החזקת ראש יציבה, עניין באוכל).',
    minAge: 0,
    maxAge: 4,
    recommendedStage: 0,
  },
  {
    id: 'stage-1',
    title: '6 חודשים (מוכנות מ-4 ח׳)',
    label: 'חשיפה ראשונית',
    desc: 'מתחילים סביב גיל 6 חודשים (ובהתאם לסימני מוכנות החל מ-4 חודשים) עם מחיות חלקות: בטטה, גזר, קישוא, אבוקדו, תפוח, יוגורט טבעי, ואלרגנים כמו ביצה מבושלת, במבה מושרית וטחינה מדוללת. 2–3 ארוחות קטנות ביום, לצד הנקה או תמ"ל.',
    minAge: 4,
    maxAge: 7,
    recommendedStage: 1,
  },
  {
    id: 'stage-2',
    title: '7–8 חודשים',
    label: 'מרקמים וחלבונים',
    desc: 'מעבר למרקם מעוך ורך, הוספת עוף, בקר, סלמון, טופו, גלוטן ואגוזי עץ (כל אגוז בנפרד, טחון או כחמאה מדוללת). 2–3 ארוחות ביום.',
    minAge: 7,
    maxAge: 9,
    recommendedStage: 2,
  },
  {
    id: 'stage-3',
    title: '9–12 חודשים',
    label: 'אוכל אצבעות',
    desc: 'קוביות קטנות ורכות לאחיזת פינצטה, 3–4 ארוחות ביום ומרקמים משפחתיים רכים ללא מלח וסוכר.',
    minAge: 9,
    maxAge: 12,
    recommendedStage: 3,
  },
  {
    id: 'toddler',
    title: 'שנה ומעלה',
    label: 'ארוחות משפחה',
    desc: 'מעבר מלא לארוחות משפחתיות מגוונות ומזינות, ועוד 1–2 ארוחות ביניים ביום. מגיל שנה ניתן לשלב חלב פרה מלא כמשקה (ודבש) — תוך המשך הקפדה על חיתוך בטוח למניעת חנק.',
    minAge: 12,
    maxAge: 999,
    recommendedStage: 3,
  },
];

export interface DailyTip {
  icon: string;
  sub: string;
  title: string;
  content: string;
  border: string;
}

export const DAILY_TIPS: DailyTip[] = [
  {
    icon: '🕒',
    sub: 'טיפ יומי מטעימלי',
    title: 'מרווח חשיפה חכם לאלרגנים',
    content:
      'בהנחיות העדכניות אין צורך לחכות 3 ימים בין ירקות ופירות פשוטים. כשחושפים לאלרגן שכיח חדש (ביצה, בוטנים, שומשום, דגים, אגוזים), מומלץ להגיש בבוקר ולחכות כמה ימים לפני אלרגן חדש אחר. אחרי שאלרגן הוכנס, המשיכו להציע אותו באופן קבוע.',
    border: 'border-brand-sand/50 shadow-soft',
  },
  {
    icon: '🥩',
    sub: 'תזונה והתפתחות',
    title: 'ברזל — כוכב השלב הראשון',
    content:
      'החל מגיל חצי שנה מאגרי הברזל של התינוק יורדים. שלבו הודו אדום, בקר, עדשים כתומות או טחינה לצד מזון עשיר בוויטמין C (כמו עגבנייה או ברוקולי) לשיפור הספיגה.',
    border: 'border-brand-sand/50 shadow-soft',
  },
  {
    icon: '🔁',
    sub: 'סבלנות והתמדה',
    title: 'סירב/ה לטעום? זה טבעי לגמרי!',
    content:
      'מחקרים מראים שתינוקות זקוקים לעיתים ל-10 עד 15 חשיפות כדי לקבל טעם חדש. פרצוף חמוץ אינו בהכרח סירוב — נסו שוב בעוד כמה ימים או במרקם אחר.',
    border: 'border-brand-sand/50 shadow-soft',
  },
  {
    icon: '💧',
    sub: 'שתייה נכונה',
    title: 'מים מכוס פתוחה מגיל 6 חודשים',
    content:
      'עם התחלת המוצקים אפשר להציע לגימות קטנות של מים בכוס פתוחה או כוס קש לצד הארוחה. מים להכנת תמ"ל — רתוחים ומקוררים עד גיל שנה. הימנעו ממיצי פירות ומשקאות ממותקים.',
    border: 'border-brand-sand/50 shadow-soft',
  },
  {
    icon: '🥜',
    sub: 'מניעת אלרגיות',
    title: 'דילול מלא של חמאות אגוזים וטחינה',
    content:
      'ממרחים סמיכים כמו חמאת בוטנים, חמאת שקדים וטחינה גולמית עלולים להידבק לחך ולהוות סכנת חנק. יש לדלל אותם תמיד במים חמימים, דייסה או מחית פירות למרקם נוזלי.',
    border: 'border-brand-blush/50 shadow-soft',
  },
  {
    icon: '🍽️',
    sub: 'אכילה משותפת',
    title: 'תינוקות לומדים מחיקוי',
    content:
      'אכלו יחד עם התינוק בזמן הטעימה! כשהוא רואה אתכם נהנים מאותו ירק או פרי, הסקרנות שלו גוברת והמוכנות לטעום עולה משמעותית.',
    border: 'border-brand-sand/50 shadow-soft',
  },
  {
    icon: '🍯',
    sub: 'בטיחות מעל הכל',
    title: 'ללא דבש, מלח וסוכר עד גיל שנה',
    content:
      'דבש אסור מתחת לגיל שנה מחשש לבוטוליזם, מלח מעמיס על הכליות הצעירות, וסוכר מרגיל לטעם מתוק. במקום זאת, העשירו טעמים עם קינמון, כמון ועשבי תיבול.',
    border: 'border-brand-blush/50 shadow-soft',
  },
  {
    icon: '🤏',
    sub: 'מוטוריקה עדינה',
    title: 'המעבר לאוכל אצבעות',
    content:
      'סביב גיל 8–9 חודשים מתפתחת "אחיזת הפינצטה" (אגודל ואצבע). זה הזמן להציע קוביות רכות מאוד בגודל גרגר חומוס שניתן למעוך בקלות בין שתי אצבעות.',
    border: 'border-brand-sand/50 shadow-soft',
  },
];

export const getDailyTip = (date = new Date()): DailyTip => {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - startOfYear.getTime();
  const dayOfYear = Math.floor(diff / (1000 * 60 * 60 * 24));
  return DAILY_TIPS[Math.abs(dayOfYear) % DAILY_TIPS.length];
};
