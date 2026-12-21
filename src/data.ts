import { FoodItem } from './types';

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
  { id: 'f50', name: 'במבה (בוטנים)', icon: '🥜', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: 'כמה חטיפי במבה מושרים במעט מים, חלב אם או תמ"ל עד מחית רכה לגמרי. לא במבה יבשה לתינוק שעדיין לא אוכל מרקמים.', allergenGroup: 'peanut', image: "/images/f50.jpg" },
  // דגנים
  { id: 'f29', name: 'שיבולת שועל (דייסה)', icon: '🌾', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: 'בישול עם מים/חלב אם/תמ"ל להכנת דייסה דלילה.', image: "/images/f29.jpg" },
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
  { id: 'f46', name: 'אגוזי מלך', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'אגוזי מלך טחונים דק כמו קמח, או חמאת אגוזי מלך חלקה מדוללת, בתוך דייסה או מחית. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'walnut', image: "/images/f46.jpg" },
  { id: 'f47', name: 'קשיו', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'חמאת קשיו חלקה מדוללת במים חמימים, או קשיו טחון דק בתוך דייסה. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'cashew', image: "/images/f47.jpg" },
  { id: 'f48', name: 'פיסטוק', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'פיסטוק לא מלוח טחון דק מאוד, או ממרח פיסטוק טבעי מדולל, בתוך דייסה או יוגורט. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'pistachio', image: "/images/f48.jpg" },
  { id: 'f49', name: 'אגוזי לוז', icon: '🌰', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: 'לוז טחון דק, או ממרח לוז טבעי ללא סוכר וקקאו מדולל, בתוך דייסה. לא אגוז שלם או שבור עד גיל 5.', allergenGroup: 'hazelnut', image: "/images/f49.jpg" },
  // דגנים
  { id: 'f34', name: 'קינואה', icon: '🌾', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול יסודי במים עד ריכוך מלא ופתיחת הגרגרים, וטחינה או מעיכה.", image: "/images/f34.jpg" },
  { id: 'f37', name: 'גריסי פנינה (שעורה)', icon: '🌾', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול ארוך מאוד עד ריכוך מוחלט וטחינה חלקה (מכיל גלוטן).", allergenGroup: 'gluten', image: "/images/f37.jpg" },
  { id: 'f42', name: 'פסטה (חיטה)', icon: '🍝', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול פסטה קטנה (פתיתים/כוכבים) עד רכות יתרה, או חיתוך לחלקים קטנים מאוד.", allergenGroup: 'gluten', image: "/images/f42.jpg" },
  { id: 'f51', name: 'לחם / פיתה רכה', icon: '🍞', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "רצועות טוסט קלוי קלות מרוחות באבוקדו/טחינה, או קרעי לחם רכים מושרים במרק או יוגורט. הימנעו מלחם לבן טרי ודביק שמתכדרר בחך.", allergenGroup: 'gluten', image: "/images/f51.jpg" },
  { id: 'f52', name: 'קוסקוס', icon: '🥣', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "קוסקוס דק מבושל רך מאוד ולח במרק ירקות או ברוטב, או מעורבב עם מחית כדי שלא יתפזר יבש.", allergenGroup: 'gluten', image: "/images/f52.jpg" },
  { id: 'f54', name: 'כוסמת', icon: '🌾', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול יסודי במים עד ריכוך מלא (מרקם רך דמוי דייסה) ומעיכה קלה עם ירק או מרק.", image: "/images/f54.jpg" },
  // פירות שלב 2 נוספים
  { id: 'f58', name: 'קיווי', icon: '🥝', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "קיווי בשל ורך מאוד, קלוף לחלוטין ומעוך במזלג או חתוך לרצועות רכות וגדולות.", image: "/images/f58.jpg" },
  { id: 'f59', name: 'אוכמניות', icon: '🫐', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "חובה למעוך כל אוכמנייה שטוחה בין האצבעות או לחתוך לרבעים. לעולם לא להגיש אוכמניות שלמות ועגולות — סכנת חנק!", image: "/images/f59.jpg" },
  { id: 'f60', name: 'משמש', icon: '🍑', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "משמש בשל, סילוק גלעין וקילוף קליפה (או אידוי קצר לריכוך), מעיכה או חיתוך לרצועות רכות.", image: "/images/f60.jpg" },
  // חלבונים שלב 2 נוספים
  { id: 'f64', name: 'כבד עוף', icon: '🥩', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, servingSuggestion: "בישול מלא עד שאין ורוד כלל וטחינה חלקה עם ירקות מתוקים (בטטה/גזר). עשיר מאוד בברזל — עד פעם בשבוע בכמות קטנה.", image: "/images/f64.jpg" },
  // תיבול
  { id: 's3', name: 'כמון', icon: '🧂', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "הוספת קמצוץ קטן למחית ירקות או קטניות.", image: "/images/s3.jpg" },
  { id: 's4', name: 'קינמון', icon: '🪵', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "הוספת קמצוץ למחית פירות או דייסה.", image: "/images/s4.jpg" },
  { id: 's6', name: 'שמיר', icon: '🌿', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "עלים שטופים היטב וקצוצים דק מאוד בתוך מרק, קציצות, ביצה או יוגורט (ללא גבעולים קשים).", image: "/images/s6.jpg" },
  { id: 's7', name: 'כוסברה', icon: '🌿', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "עלים שטופים וקצוצים דק מאוד בתוך קציצות, עדשים, דג או מחית אבוקדו.", image: "/images/s7.jpg" },
  { id: 's9', name: 'כורכום', icon: '🧂', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 2, isAromaticOnly: false, servingSuggestion: "קמצוץ קטן בתוך מרק ירקות, אורז, עוף או עדשים (מומלץ עם מעט שמן זית לספיגה טובה).", image: "/images/s9.jpg" },

  // ==========================================
  // שלב 3 - חשיפה מתקדמת, מרקמים ואוכל משפחתי (9-12 חודשים)
  // ==========================================
  { id: 'v8', name: 'סלק', icon: '🟣', category: 'ירקות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "בישול ארוך עד ריכוך מלא וטחינה.", image: "/images/v8.jpg" },
  { id: 'f40', name: 'גבינה לבנה', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "גבינה לבנה 5% או קוטג' ללא מלח מוסף, בכפית או מעורבבת עם ירק או פרי מוכר. אפשר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f40.jpg" },
  { id: 'f35', name: 'יוגורט טבעי', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 1, servingSuggestion: "יוגורט טבעי ללא סוכר בכפית, לבד או עם פרי מעוך. אפשר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f35.jpg" },
  { id: 'f28', name: 'חלב פרה', icon: '🥛', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "חלב פרה כמשקה רק מגיל שנה. לפני כן אפשר מעט חלב מבושל בתוך דייסה; יוגורט וגבינה לבנה כבר מגיל 6 חודשים.", allergenGroup: 'milk', image: "/images/f28.jpg" },
  { id: 'f53', name: 'בורגול', icon: '🌾', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "בורגול דק מבושל רך מאוד במרק או כחלק מקציצות רכות ומג'דרה עדינה.", allergenGroup: 'gluten', image: "/images/f53.jpg" },
  { id: 'f55', name: 'פתיתים', icon: '🍝', category: 'דגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "בישול עד רכות מלאה עם רוטב עגבניות או מרק — נהדר לתרגול אחיזת פינצטה (ללא אבקת מרק).", allergenGroup: 'gluten', image: "/images/f55.jpg" },
  { id: 'f56', name: 'תירס', icon: '🌽', category: 'דגנים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "גרגרי תירס מבושלים היטב ומרוסקים/מעוכים או בלביבות רכות. לעולם לא פופקורן עד גיל 5!", image: "/images/f56.jpg" },
  { id: 'f57', name: 'תמר', icon: '🌴', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "תמר מג'הול מגולען, קלוף, מושרה במים חמימים וטחון למחית דלילה בתוך דייסה או יוגורט. לעולם לא תמר שלם או גושי ודביק.", image: "/images/f57.jpg" },
  { id: 'f61', name: 'אפרסמון', icon: '🍊', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "רק אפרסמון בשל ורך מאוד, קלוף לחלוטין ללא עלי גביע וגרעינים, מעוך או חתוך לקוביות רכות.", image: "/images/f61.jpg" },
  { id: 'f62', name: 'ענבים', icon: '🍇', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "חובה לחתוך כל ענב לאורך לרבעים דקים! לעולם לא להגיש ענב שלם או חצוי לרוחב עד גיל 5 — סכנת חנק חמורה.", image: "/images/f62.jpg" },
  { id: 'f63', name: 'תאנה', icon: '🟣', category: 'פירות', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "תאנה טרייה ובשלה מאוד, קלופה, מעוכה או חתוכה לרבעים לאורך (ללא תאנים מיובשות קשות).", image: "/images/f63.jpg" },
  { id: 'f65', name: 'כבש', icon: '🍖', category: 'חלבונים', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "בישול ארוך עד שהבשר מתפרק לסיבים רכים מאוד, קצוץ דק לח או כקציצה רכה ברוטב. עשיר בברזל ואבץ.", image: "/images/f65.jpg" },
  { id: 'f66', name: 'גבינה צהובה (דלת מלח)', icon: '🧀', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "גבינה מפוסטרת דלת נתרן (כמו מוצרלה/ריקוטה/צהובה מופחתת מלח), מגוררת דק או מומסת בתוך חביתה או מאפה.", allergenGroup: 'milk', image: "/images/f66.jpg" },
  { id: 'f67', name: 'חמאה (ללא מלח)', icon: '🧈', category: 'אלרגנים', isAllergen: true, status: 'נעול', attempts: [], recommendedPhase: 3, servingSuggestion: "חמאה מפוסטרת ללא מלח בכמות קטנה, מומסת על ירקות מאודים, דייסה או מרוחה דק על רצועת טוסט.", allergenGroup: 'milk', image: "/images/f67.jpg" },
  { id: 's8', name: 'בזיליקום', icon: '🌿', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, isAromaticOnly: false, servingSuggestion: "עלים טריים שטופים וקצוצים דק מאוד ברוטב עגבניות, פסטה, חביתה או פסטו ביתי ללא מלח ואגוזים שלמים.", image: "/images/s8.jpg" },
  { id: 's10', name: 'אורגנו', icon: '🌿', category: 'תיבול', isAllergen: false, status: 'נעול', attempts: [], recommendedPhase: 3, isAromaticOnly: false, servingSuggestion: "קמצוץ אורגנו יבש או טרי קצוץ דק בתוך רוטב עגבניות, ירקות אפויים או עוף.", image: "/images/s10.jpg" }
];
