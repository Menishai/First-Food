import { FoodItem } from './types';

export const tipsData: Record<string, { title: string, content: string, icon: string, sub: string, bg: string, border: string, textMain: string, textDark: string }> = {
  'הכל': {
     title: 'חשיפה הדרגתית ומרווח חכם לאלרגנים',
     content: 'הציעו כל מאכל כמה פעמים כדי שהתינוק יכיר את הטעם. אלרגנים שכיחים (בוטנים, ביצה, שומשום, דגים, אגוזים) הכניסו אחד בכל פעם, בבוקר, וחכו כמה ימים לפני אלרגן חדש. אחרי שאלרגן הוכנס — המשיכו להציע אותו באופן קבוע.',
     icon: '🕒',
     sub: 'טיפ מנצח מטעימלי',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  },
  'ירקות': {
     title: 'התחילו עם ירקות מתוקים',
     content: 'ירקות כמו בטטה, גזר ודלעת הם התחלה מצוינת! חשוב לאדות ולטחון היטב למרקם חלק במיוחד לטעימות הראשונות.',
     icon: '🍠',
     sub: 'מומלץ לחשיפה מגיל חצי שנה',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  },
  'פירות': {
     title: 'פירות אחרי ירקות',
     content: 'מומלץ להתחיל קודם עם ירקות כדי שהתינוק יתרגל לטעמים פחות מתוקים. לאחר מכן, פירות כמו תפוח או אגס טחונים הם להיט.',
     icon: '🍎',
     sub: 'עשירים בויטמינים וטעימים',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  },
  'חלבונים': {
     title: 'העשרת ברזל חיונית',
     content: 'מגיל חצי שנה מאגרי הברזל מדלדלים, ולכן בשר, הודו ועוף נחוצים מאד. טחנו אותם למרקם דליל עם ציר או מי בישול.',
     icon: '🍗',
     sub: 'התפתחות ובניית שריר',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  },
  'אלרגנים': {
     title: 'חשיפה זהירה בבוקר',
     content: 'חשפו לאלרגנים בשעות הבוקר, לא בזמן מחלה, וכאשר התינוק נינוח. כך תוכלו להגיב מיד לכל תגובה.',
     icon: '⚠️',
     sub: 'בטיחות קודמת לכל',
     bg: 'bg-white',
     border: 'border-brand-blush/30 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-red-700 font-serif'
  },
  'דגנים': {
     title: 'פחמימות מורכבות',
     content: 'שיבולת שועל היא בחירה נהדרת – מזינה, עשירה בסיבים וקלה לעיכול. ניתן לערבב עם מים, חלב אם או תמ"ל.',
     icon: '🌾',
     sub: 'סיבים תזונתיים ושובע',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  },
  'רגישויות': {
     title: 'מעקב ודיווח רפואי',
     content: 'כאן מרוכזים המזונות שעוררו תגובה אלרגית. במקרה של רגישות, הפסיקו חשיפה ופנו לייעוץ של רופא ילדים או אלרגולוג.',
     icon: '🩺',
     sub: 'ייעוץ רפואי ולמעקב',
     bg: 'bg-white',
     border: 'border-brand-blush/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-red-700 font-serif'
  },
  'תיבול': {
     title: 'תיבול וטעם',
     content: 'הוסיפו טעמים חדשים (כמו כמון, קינמון) למזון קיים כדי לגוון את התזונה של התינוק.',
     icon: '🌿',
     sub: 'חשיפה לטעמים שונים',
     bg: 'bg-white',
     border: 'border-brand-sand/50 shadow-soft',
     textMain: 'text-brand-olive/70',
     textDark: 'text-brand-primary font-serif'
  }
};

export const initialFoods: FoodItem[] = [
  // שלב 1 - חשיפה ראשונית
  // ==========================================
  // ירקות
  { id: 'f1', name: 'בטטה', icon: '🍠', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "אידוי או בישול עד ריכוך ומעיכה למחית חלקה.", image: "/images/f1.jpg" },
  { id: 'f2', name: 'גזר', icon: '🥕', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף, בישול במים עד ריכוך מלא וטחינה.", image: "/images/f2.jpg" },
  { id: 'f3', name: 'קישוא', icon: '🥒', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף (אופציונלי), בישול קצר וטחינה.", image: "/images/f3.jpg" },
  { id: 'f4', name: 'דלעת', icon: '🎃', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "בישול במים או אידוי ומעיכה.", image: "/images/f4.jpg" },
  { id: 'f10', name: 'אבוקדו', icon: '🥑', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "מעיכה במזלג (ללא בישול).", image: "/images/f10.jpg" },
  { id: 'f33', name: 'דלורית', icon: '🎃', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף, סילוק גרעינים, אידוי או אפייה בתנור עד ריכוך מלא וטחינה.", image: "/images/f33.jpg" },
  { id: 'f39', name: 'עגבנייה', icon: '🍅', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "חליטה במים רותחים, קילוף הקליפה, הוצאת הזרעים וטחינה או ריסוק דק.", image: "/images/f39.jpg" },
  { id: 'f44', name: 'מלפפון', icon: '🥒', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף מלא, גירוד דק מאוד במגררת (פומפייה). לעולם לא להגיש פרוסות עגולות.", image: "/images/f44.jpg" },
  // פירות
  { id: 'f11', name: 'תפוח', icon: '🍎', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "אידוי קל וטחינה, או גרור דק מאוד.", image: "/images/f11.jpg" },
  { id: 'f12', name: 'אגס', icon: '🍐', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף וטחינה (בשלב מתקדם אפשר לגרד).", image: "/images/f12.jpg" },
  { id: 'f13', name: 'בננה', icon: '🍌', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "מעיכה במזלג למרקם חלק.", image: "/images/f13.jpg" },
  { id: 'f14', name: 'מלון', icon: '🍈', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף הקליפה, סילוק הגרעינים וטחינה למחית חלקה, או חיתוך לקוביות רכות מאוד בשלב מתקדם.", image: "/images/f14.jpg" },
  { id: 'f15', name: 'אבטיח', icon: '🍉', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "סילוק מלא של הגרעינים והקליפה, ומעיכה או חיתוך לרצועות רכות וגדולות (ללא קוביות קשות).", image: "/images/f15.jpg" },
  { id: 'f31', name: 'שזיף', icon: '🍇', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "קילוף הקליפה, אידוי הפרי במעט מים חמימים, וטחינה למחית דלילה וחלקה.", image: "/images/f31.jpg" },
  // חלבונים
  { id: 'f20', name: 'הודו (אדום)', icon: '🦃', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "בישול ארוך עם ירקות שורש וטחינה דקה מאוד.", image: "/images/f20.jpg" },
  { id: 'f22', name: 'עדשים (כתומות)', icon: '🍛', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "בישול עד ריכוך מלא (מתפרק בקלות) וטחינה.", image: "/images/f22.jpg" },
  { id: 'f23', name: 'חומוס', icon: '🧆', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "השריה ממושכת, בישול עד ריכוך מלא, קילוף קליפות (מומלץ בהתחלה) וטחינה חלקה עם מעט מים.", image: "/images/f23.jpg" },
  // אלרגנים
  { id: 'f24', name: 'טחינה (שומשום)', icon: '🫙', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "טחינה גולמית מדוללת מאוד במים.", allergenGroup: 'sesame', image: "/images/f24.jpg" },
  { id: 'f25', name: 'חמאת בוטנים', icon: '🥜', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: 'חובה לדלל במים או חלב אם/תמ"ל עד מרקם נוזלי מאוד. אסור לתת כגוש.', allergenGroup: 'peanut', image: "/images/f25.jpg" },
  { id: 'f50', name: 'במבה (בוטנים)', icon: '🥜', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: 'כמה חטיפי במבה מושרים במעט מים, חלב אם או תמ"ל עד מחית רכה לגמרי. לא במבה יבשה לתינוק שעדיין לא אוכל מרקמים.', allergenGroup: 'peanut' },
  // דגנים
  { id: 'f29', name: 'שיבולת שועל', icon: '🌾', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: 'בישול עם מים/חלב אם/תמ"ל להכנת דייסה דלילה.', image: "/images/f29.jpg" },
  { id: 'f30', name: 'אורז', icon: '🍚', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "בישול רך מאוד וטחינה.", image: "/images/f30.jpg" },
  // תיבול
  { id: 's1', name: 'שורש פטרוזיליה', icon: '🌿', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, isAromaticOnly: true, servingSuggestion: "בישול בתוך המרק להענקת טעם והוצאה לפני הטחינה.", image: "/images/s1.jpg" },
  { id: 's2', name: 'שום', icon: '🧄', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, isAromaticOnly: true, servingSuggestion: "בישול שן שלמה והוצאתה.", image: "/images/s2.jpg" },
  { id: 's5', name: 'בצל', icon: '🧅', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, isAromaticOnly: true, servingSuggestion: "בישול בתוך המרק להענקת טעם והוצאה לפני הטחינה.", image: "/images/s5.jpg" },

  // ==========================================
  // שלב 2 - התקדמות במרקמים
  // ==========================================
  // ירקות
  { id: 'f5', name: 'תפוח אדמה', icon: '🥔', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול עד ריכוך ומעיכה (עדיף עם מעט נוזלי בישול).", image: "/images/f5.jpg" },
  { id: 'f6', name: 'ברוקולי', icon: '🥦', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "אידוי פרחי הברוקולי וטחינה.", image: "/images/f6.jpg" },
  { id: 'f7', name: 'כרובית', icon: '🥦', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "אידוי פרחי הכרובית וטחינה.", image: "/images/f7.jpg" },
  { id: 'f8', name: 'אפונה', icon: '🫛', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול וטחינה דקה מאוד (מומלץ לסנן קליפות בשלב ראשון).", image: "/images/f8.jpg" },
  { id: 'f9', name: 'שעועית ירוקה', icon: '🫛', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "קיצוץ הקצוות, אידוי או בישול עד ריכוך מוחלט וטחינה דקה (מומלץ לסנן סיבים בשלב ראשון).", image: "/images/f9.jpg" },
  { id: 'f36', name: 'תרד', icon: '🥬', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "אידוי קצר, סחיטה יסודית של נוזלים עודפים וטחינה למחית חלקה.", image: "/images/f36.jpg" },
  // פירות
  { id: 'f16', name: 'מנגו', icon: '🥭', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "טחינה למחית חלקה.", image: "/images/f16.jpg" },
  { id: 'f17', name: 'פפאיה', icon: '🥭', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "קילוף מלא, סילוק הגרעינים השחורים ומעיכה במזלג למחית רכה ונימוחה.", image: "/images/f17.jpg" },
  { id: 'f18', name: 'אפרסק', icon: '🍑', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "קילוף הקליפה השעירה, סילוק הגלעין, אידוי קצר אם אינו בשל במיוחד וטחינה למחית חלקה.", image: "/images/f18.jpg" },
  { id: 'f38', name: 'תות שדה', icon: '🍓', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "שטיפה יסודית, הסרת העלים הירוקים וטחינה למחית חלקה, או חיתוך לרבעים לאורך (למניעת חנק).", image: "/images/f38.jpg" },
  { id: 'f43', name: 'תפוז', icon: '🍊', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "פילוט יסודי (הסרת הקליפה הלבנה, הגרעינים והקרומים) ומעיכה או חיתוך דק של בשר הפרי הרך. אין לתת מיץ פירות מתחת לגיל שנה.", image: "/images/f43.jpg" },
  // חלבונים
  { id: 'f19', name: 'עוף', icon: '🍗', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול ארוך במרק עד ריכוך מלא וטחינה חלקה מאוד עם נוזלי הבישול או מחית ירקות (למניעת יובש).", image: "/images/f19.jpg" },
  { id: 'f21', name: 'בקר', icon: '🥩', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול ארוך וטחינה חלקה במיוחד.", image: "/images/f21.jpg" },
  // אלרגנים
  { id: 'f26', name: 'ביצה', icon: '🥚', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "ביצה קשה מבושלת היטב, טחונה בתוך מחית ירקות.", allergenGroup: 'egg', image: "/images/f26.jpg" },
  { id: 'f27', name: 'דג', icon: '🐟', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "אפייה או אידוי מלא של פילה דג לבן (כמו בקלה/דניס), בדיקה ידנית קפדנית להיעדר עצמות ומעיכה לחה.", allergenGroup: 'fish', image: "/images/f27.jpg" },
  { id: 'f32', name: 'סלמון', icon: '🐟', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול יסודי של הפילה, פירוק קפדני לווידוא היעדר עצמות ומעיכה דקה.", allergenGroup: 'fish', image: "/images/f32.jpg" },
  { id: 'f41', name: 'טופו (סויה)', icon: '🫘', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול או אידוי של טופו רך ומעיכה למרקם חלק או חיתוך לקוביות קטנות במיוחד.", allergenGroup: 'soy', image: "/images/f41.jpg" },
  { id: 'f45', name: 'חמאת שקדים', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'חובה לדלל היטב במים חמימים, דייסה או מחית פירות עד מרקם נוזלי לחלוטין. אסור לתת במרקם סמיך או כגוש.', allergenGroup: 'almond', image: "/images/f45.jpg" },
  { id: 'f46', name: 'אגוזי מלך', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'אגוזי מלך טחונים דק כמו קמח, או חמאת אגוזי מלך חלקה מדוללת, בתוך דייסה או מחית. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'walnut' },
  { id: 'f47', name: 'קשיו', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'חמאת קשיו חלקה מדוללת במים חמימים, או קשיו טחון דק בתוך דייסה. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'cashew' },
  { id: 'f48', name: 'פיסטוק', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'פיסטוק לא מלוח טחון דק מאוד, או ממרח פיסטוק טבעי מדולל, בתוך דייסה או יוגורט. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'pistachio' },
  { id: 'f49', name: 'אגוזי לוז', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'לוז טחון דק, או ממרח לוז טבעי ללא סוכר וקקאו מדולל, בתוך דייסה. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'hazelnut' },
  // דגנים
  { id: 'f34', name: 'קינואה', icon: '🌾', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול יסודי במים עד ריכוך מלא ופתיחת הגרגרים, וטחינה או מעיכה.", image: "/images/f34.jpg" },
  { id: 'f37', name: 'גריסי פנינה', icon: '🌾', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול ארוך מאוד עד ריכוך מוחלט וטחינה חלקה (מכיל גלוטן).", allergenGroup: 'gluten', image: "/images/f37.jpg" },
  { id: 'f42', name: 'פסטה (חיטה)', icon: '🍝', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול פסטה קטנה (פתיתים/כוכבים) עד רכות יתרה, או חיתוך לחלקים קטנים מאוד.", allergenGroup: 'gluten', image: "/images/f42.jpg" },
  // תיבול
  { id: 's3', name: 'כמון', icon: '🧂', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "הוספת קמצוץ קטן למחית ירקות או קטניות.", image: "/images/s3.jpg" },
  { id: 's4', name: 'קינמון', icon: '🪵', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "הוספת קמצוץ למחית פירות או דייסה.", image: "/images/s4.jpg" },

  // ==========================================
  // שלב 3 - חשיפה מאוחרת (9-12 חודשים)
  // ==========================================
  { id: 'v8', name: 'סלק', icon: '🟣', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "בישול ארוך עד ריכוך מלא וטחינה.", image: "/images/v8.jpg" },
  { id: 'f40', name: 'גבינה לבנה', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "גבינה לבנה 5% או קוטג' ללא מלח מוסף, בכפית או מעורבבת עם ירק או פרי מוכר. אפשר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f40.jpg" },
  { id: 'f35', name: 'יוגורט טבעי', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "יוגורט טבעי ללא סוכר בכפית, לבד או עם פרי מעוך. אפשר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f35.jpg" },
  { id: 'f28', name: 'חלב פרה', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "חלב פרה כמשקה רק מגיל שנה. לפני כן אפשר מעט חלב מבושל בתוך דייסה; יוגורט וגבינה לבנה כבר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f28.jpg" }
];
