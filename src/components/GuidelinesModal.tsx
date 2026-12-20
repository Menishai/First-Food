import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { X, AlertTriangle, Droplets, Egg, Eye, Info, PhoneCall, ShieldAlert, CupSoda } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';
import { ChokingFirstAidIllustrations, SafeCuttingIllustrations } from './SafetyIllustrations';

interface GuidelinesModalProps {
  onClose: () => void;
}

export const GuidelinesModal: React.FC<GuidelinesModalProps> = ({ onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalA11y(modalRef, onClose);

  const safetyCards = [
    {
      title: 'דבש — אסור עד גיל שנה',
      desc: 'אסור לתת דבש (גם מבושל או אפוי) מתחת לגיל שנה מחשש לחיידק הקלוסטרידיום בוטולינום, העלול לגרום לבוטוליזם של תינוקות.',
      icon: '🍯',
      alert: true,
    },
    {
      title: 'סכנת חנק וחיתוך בטוח',
      desc: 'מזונות עגולים (ענבים, עגבניות שרי, אוכמניות גדולות, נקניקיות) חובה לחתוך לרבעים לאורך. ירקות/פירות קשים (גזר, תפוח, מלפפון) רק מבושלים רך או מגוררים דק. אגוזים וזרעים — טחונים/מדוללים בלבד עד גיל 5.',
      element: <AlertTriangle size={20} className="text-red-600" />,
      alert: true,
    },
    {
      title: 'מלח, סוכר ומיצי פירות',
      desc: 'אין להוסיף מלח (עומס על הכליות) או סוכר למזון התינוק. בנוסף, מומלץ להימנע לחלוטין ממיצי פירות מתחת לגיל שנה — הציעו פרי אמיתי ומעוך/רך, ומים רתוחים ומקוררים מכוס פתוחה מגיל 6 חודשים.',
      element: <CupSoda size={20} className="text-brand-sage" />,
      alert: false,
    },
    {
      title: 'חלב פרה ומוצרי חלב',
      desc: 'חלב פרה כמשקה — רק מגיל שנה. מוצרי חלב לא ממותקים (יוגורט טבעי, גבינה לבנה, לבן) אפשר להציע כבר מגיל 6 חודשים, כחלק מהמזון המשלים (חוזר משרד הבריאות, 2021).',
      icon: '🥛',
      alert: false,
    },
    {
      title: 'ביצים ודגים — מבושלים היטב בלבד',
      desc: 'ביצים יש לבשל לחלוטין (ביצה קשה/מקושקשת יבשה, ללא ביצה רכה). דגים חייבים להיות מבושלים היטב ובדוקים ידנית בקפדנות להסרת כל עצם קטנה.',
      element: <Egg size={20} className="text-brand-sage" />,
      alert: false,
    },
    {
      title: 'מזון לא מפוסטר ובשר/דג נא',
      desc: 'הימנעו לחלוטין מגבינות או מיצים לא מפוסטרים, סושי, דגים נאים, נבטים חיים או בשר שאינו מבושל עד הסוף.',
      element: <Droplets size={20} className="text-brand-sage" />,
      alert: false,
    },
    {
      title: 'השגחה מלאה וישיבה זקופה',
      desc: 'האכילו תמיד בישיבה זקופה ויציבה (בכיסא אוכל או על הברכיים), לעולם לא בשכיבה, בנסיעה או ללא השגחת מבוגר צמודה.',
      element: <Eye size={20} className="text-brand-sage" />,
      alert: false,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-brand-olive/35 backdrop-blur-sm overflow-x-hidden overflow-y-auto p-3"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="דגשי בטיחות וחירום"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        initial={{ scale: 0.98, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 5 }}
        className="bg-white w-full max-w-lg rounded-2xl shadow-xl flex flex-col max-h-[86dvh] relative z-10 overflow-hidden border border-brand-sand/50 touch-pan-y outline-none"
      >
        <div className="px-5 py-4 flex justify-between items-center bg-white border-b border-brand-sand/40 select-none">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-xl border border-brand-sand/40 shadow-soft">
              <Info size={18} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-base font-serif font-bold text-brand-olive leading-none">
                דגשי בטיחות וחירום — טעימלי
              </h2>
              <p className="text-xs font-bold text-brand-olive/70 mt-1">
                מידע כללי לחירום ולבטיחות — אינו מחליף ייעוץ רפואי
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון בטיחות"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/70 transition-colors active:scale-90"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3.5 no-scrollbar">
          {/* Emergency Anaphylaxis Protocol */}
          <div className="bg-red-50 border-2 border-red-300 rounded-xl p-4 flex flex-col gap-2 shadow-soft">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-red-800">
                <ShieldAlert size={20} className="shrink-0" />
                <h3 className="font-serif font-bold text-sm">מתי פונים לחירום (חייגו 101 מד"א)?</h3>
              </div>
              <a
                href="tel:101"
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600 text-white text-sm font-bold shadow-soft hover:bg-red-700 transition-colors shrink-0"
              >
                <PhoneCall size={16} />
                חיוג 101
              </a>
            </div>
            <p className="text-xs text-red-900 font-semibold leading-relaxed">
              במקרה של תגובה אלרגית חריפה (אנפילקסיס) — הפסיקו מיד את האכילה והזעיקו עזרה רפואית דחופה אם מופיע אחד מהסימנים:
            </p>
            <ul className="text-xs text-red-900/90 list-disc list-inside space-y-1 font-bold">
              <li>קשיי נשימה, צפצופים, שיעול טורדני מתמשך או צרידות פתאומית</li>
              <li>נפיחות בשפתיים, בלשון, בעיניים או בפנים</li>
              <li>פריחה מפושטת מהירה (סרפדת), חיוורון קיצוני, אפאתיות או הקאות חוזרות</li>
            </ul>
          </div>

          {/* Gagging vs Choking Practical Guide */}
          <div className="bg-brand-cream/50 border border-brand-sand rounded-xl p-4 flex flex-col gap-2.5 shadow-soft">
            <h3 className="font-serif font-bold text-sm text-brand-sage">
              הבדל חשוב להורים: השתנקות (Gagging) מול חנק (Choking)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bg-white p-3 rounded-lg border border-brand-sand/70">
                <div className="text-xs font-bold text-brand-sage mb-1">🟢 רפלקס השתנקות (תקין ומגן)</div>
                <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
                  <strong>רועש:</strong> שיעול, קולות הקאה, האדמת פנים ודחיפת המזון החוצה בלשון. שמרו על רוגע ותנו לתינוק להתמודד — אל תדחפו אצבעות לפה!
                </p>
              </div>
              <div className="bg-red-50/70 p-3 rounded-lg border border-red-200">
                <div className="text-xs font-bold text-red-700 mb-1">🔴 חנק אמיתי (מצב חירום!)</div>
                <p className="text-xs text-red-900/85 font-semibold leading-relaxed">
                  <strong>שקט:</strong> התינוק אינו מסוגל להשתעל, לבכות או לנשום, והשפתיים והעור מכחילים. פעלו מיד לפי השלבים שלמטה והזעיקו 101.
                </p>
              </div>
            </div>
          </div>

          {/* Infant choking first aid (under 1 year) */}
          <div className="bg-white border-2 border-red-200 rounded-xl p-4 flex flex-col gap-2.5 shadow-soft">
            <h3 className="font-serif font-bold text-sm text-red-800">מה עושים כשתינוק (עד גיל שנה) נחנק</h3>
            <ChokingFirstAidIllustrations />
            <ol className="list-decimal list-inside space-y-1.5 text-xs text-brand-olive/85 font-semibold leading-relaxed">
              <li>אם התינוק משתעל בכוח — אל תתערבו. השגיחו ועודדו אותו להמשיך להשתעל.</li>
              <li>אם הוא לא משתעל, לא בוכה ולא נושם — בקשו ממישהו לחייג 101 מיד. לבד? חייגו 101 ברמקול והמשיכו לפעול.</li>
              <li>השכיבו את התינוק על הבטן לאורך האמה, ראשו נמוך מגופו, ותמכו בלסת. תנו עד 5 טפיחות חזקות בין השכמות, בבסיס כף היד.</li>
              <li>הפכו אותו על הגב, ראש נמוך, ובצעו עד 5 לחיצות חזה בשתי אצבעות, במרכז בית החזה מעט מתחת לקו הפטמות.</li>
              <li>חזרו על 5 טפיחות ו-5 לחיצות עד שהגוף הזר נפלט או עד שצוות מד"א מגיע.</li>
              <li>אם התינוק מאבד הכרה — התחילו החייאה והמשיכו עד הגעת מד"א.</li>
            </ol>
            <p className="text-xs text-brand-olive/70 font-bold leading-relaxed">
              אל תכניסו אצבע לפה כדי לחפש את הגוף הזר. מומלץ מאוד לעבור קורס עזרה ראשונה לתינוקות.
            </p>
          </div>

          {/* Visual Safe-Cutting Guide */}
          <SafeCuttingIllustrations />

          {/* Core Guidelines */}
          {safetyCards.map((item, idx) => (
            <div
              key={idx}
              className={`bg-white border p-4 rounded-xl flex items-start gap-3 shadow-soft ${
                item.alert ? 'border-red-200 bg-red-50/20' : 'border-brand-sand/50'
              }`}
            >
              <div className="text-xl shrink-0 mt-0.5">
                {item.element ? item.element : item.icon}
              </div>
              <div className="flex flex-col gap-0.5">
                <h3 className="font-serif font-bold text-sm text-brand-olive">{item.title}</h3>
                <p className="text-xs text-brand-olive/75 leading-relaxed font-semibold">{item.desc}</p>
              </div>
            </div>
          ))}

          <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed px-1 pb-1">
            מקורות: חוזר אגף התזונה של משרד הבריאות על הזנת תינוקות ופעוטות (אוקטובר 2021); הנחיות עזרה ראשונה לתינוקות של
            קופות החולים ומשרד החינוך. המידע כללי ואינו מחליף ייעוץ רפואי — בכל שאלה פנו לרופא הילדים או לטיפת חלב.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};
