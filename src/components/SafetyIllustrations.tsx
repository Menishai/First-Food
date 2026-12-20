import React from 'react';

/**
 * Clean, medically clear, 100%-offline SVG diagrams for infant choking first aid (< 1 year).
 * Emphasizes downward head tilt, jaw support (never throat), 5 back blows between shoulder blades,
 * and 5 two-finger chest thrusts just below the nipple line.
 */
export const ChokingFirstAidIllustrations: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 my-1" aria-label="איורי עזרה ראשונה לתינוק נחנק">
    {/* Illustration 1: 5 Back Blows */}
    <figure className="bg-red-50/40 border border-red-200 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-red-900">1. עד 5 טפיחות בין השכמות</span>
        <span className="text-[11px] font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded-full">על הבטן</span>
      </div>
      <svg
        viewBox="0 0 240 135"
        role="img"
        aria-label="איור: תינוק שוכב על הבטן לאורך האמה כשהראש נמוך מהגוף, תמיכה בלסת וטפיחות בין השכמות"
        className="w-full h-auto rounded-lg bg-white border border-red-100"
      >
        {/* Subtle downward tilt reference line */}
        <line x1="26" y1="112" x2="214" y2="112" stroke="#E5E0D8" strokeWidth="1.5" strokeDasharray="4 4" />
        {/* Caregiver forearm tilted down toward left (head lower) */}
        <path
          d="M210 64 L78 96 Q62 100 54 90 L58 78 L206 46 Z"
          fill="#F2D2BD"
          stroke="#C29B82"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Caregiver hand supporting jaw/cheekbones */}
        <path
          d="M54 90 Q42 86 44 74 Q48 66 60 72 L66 84 Z"
          fill="#F2D2BD"
          stroke="#C29B82"
          strokeWidth="1.8"
        />
        {/* Infant body prone (face down) along forearm, head lower on left */}
        {/* Torso & legs */}
        <path
          d="M78 72 Q122 50 170 42 Q192 40 202 52 Q196 64 176 62 L156 64 L88 82 Z"
          fill="#EBF2EC"
          stroke="#475B4C"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Infant head tilted lower than chest */}
        <circle cx="64" cy="76" r="18" fill="#FCE5D4" stroke="#475B4C" strokeWidth="2" />
        {/* Face down detail (eye/ear) */}
        <path d="M55 81 Q58 84 61 81" fill="none" stroke="#475B4C" strokeWidth="1.5" strokeLinecap="round" />
        {/* Target zone between shoulder blades */}
        <circle cx="114" cy="56" r="9" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.8" strokeDasharray="3 2" />
        {/* Striking heel of hand + motion arrow */}
        <path
          d="M114 14 L114 38"
          stroke="#DC2626"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M106 31 L114 41 L122 31"
          fill="none"
          stroke="#DC2626"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="98" y="6" width="32" height="14" rx="7" fill="#F2D2BD" stroke="#C29B82" strokeWidth="1.5" />
        {/* Downward slope indicator arrow */}
        <path d="M180 96 L94 114" stroke="#475B4C" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M100 109 L92 114 L102 117" fill="none" stroke="#475B4C" strokeWidth="1.5" strokeLinecap="round" />
        <text x="198" y="126" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#475B4C">
          ראש נמוך מהחזה · תמיכה בלסת
        </text>
      </svg>
      <figcaption className="text-xs font-semibold text-brand-olive/80 leading-snug">
        תמיכה בלסת (לא בצוואר), ראש נמוך מגובה החזה, 5 טפיחות נמרצות בבסיס כף היד בין השכמות.
      </figcaption>
    </figure>

    {/* Illustration 2: 5 Chest Thrusts */}
    <figure className="bg-red-50/40 border border-red-200 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-red-900">2. עד 5 לחיצות חזה</span>
        <span className="text-[11px] font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded-full">על הגב</span>
      </div>
      <svg
        viewBox="0 0 240 135"
        role="img"
        aria-label="איור: תינוק שוכב על הגב לאורך האמה כשהראש נמוך ותמוך, ושתי אצבעות לוחצות במרכז בית החזה מתחת לקו הפטמות"
        className="w-full h-auto rounded-lg bg-white border border-red-100"
      >
        <line x1="26" y1="112" x2="214" y2="112" stroke="#E5E0D8" strokeWidth="1.5" strokeDasharray="4 4" />
        {/* Caregiver forearm supporting infant back, tilted down toward head */}
        <path
          d="M210 66 L76 98 Q58 102 48 92 L54 80 L206 48 Z"
          fill="#F2D2BD"
          stroke="#C29B82"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Infant torso supine (face up) */}
        <path
          d="M84 74 Q124 54 170 46 Q192 44 202 54 Q196 66 176 64 L156 66 L90 84 Z"
          fill="#EBF2EC"
          stroke="#475B4C"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Infant head supported in caregiver palm, lower than chest */}
        <circle cx="64" cy="78" r="18" fill="#FCE5D4" stroke="#475B4C" strokeWidth="2" />
        <path d="M58 72 Q61 69 64 72" fill="none" stroke="#475B4C" strokeWidth="1.5" strokeLinecap="round" />
        {/* Chest target mark (below nipple line, center sternum) */}
        <circle cx="118" cy="60" r="8.5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="1.8" strokeDasharray="3 2" />
        {/* Two fingers pressing straight down onto sternum */}
        <rect x="111" y="12" width="6" height="28" rx="3" fill="#F2D2BD" stroke="#C29B82" strokeWidth="1.4" />
        <rect x="119" y="14" width="6" height="26" rx="3" fill="#F2D2BD" stroke="#C29B82" strokeWidth="1.4" />
        <path d="M118 42 L118 52" stroke="#DC2626" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M112 47 L118 54 L124 47" fill="none" stroke="#DC2626" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="198" y="126" textAnchor="end" fontSize="9.5" fontWeight="700" fill="#475B4C">
          2 אצבעות במרכז החזה · מתחת לקו הפטמות
        </text>
      </svg>
      <figcaption className="text-xs font-semibold text-brand-olive/80 leading-snug">
        הפיכה על הגב עם תמיכה בעורף, ראש נמוך, 5 לחיצות בשתי אצבעות במרכז החזה מתחת לקו הפטמות.
      </figcaption>
    </figure>
  </div>
);

/**
 * Clean visual safe-cutting guide showing ❌ unsafe round/whole shapes vs ✅ safe lengthwise quarters,
 * soft finger strips, and finely ground / thinned nut butter.
 */
export const SafeCuttingIllustrations: React.FC = () => (
  <div className="bg-white border border-brand-sand rounded-xl p-4 flex flex-col gap-3 shadow-soft">
    <div className="flex flex-col gap-0.5">
      <h3 className="font-serif font-bold text-sm text-brand-sage">✂️ מדריך חיתוך והגשה בטוחה (איך כן ואיך לא)</h3>
      <p className="text-xs font-semibold text-brand-olive/75">
        עיקרון הזהב: מבטלים צורות עגולות, קשות או דביקות בגודל קנה הנשימה.
      </p>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      {/* 1. Round fruits: Grapes / Cherry Tomatoes / Blueberries */}
      <div className="bg-brand-cream/35 border border-brand-sand/70 rounded-xl p-2.5 flex flex-col gap-2">
        <span className="text-xs font-bold text-brand-olive">ענבים, עגבניות שרי, אוכמניות</span>
        <svg viewBox="0 0 180 86" role="img" aria-label="ענב שלם אסור לעומת חיתוך לאורך לרבעים מותר" className="w-full h-auto rounded-lg bg-white border border-brand-sand/50">
          {/* Unsafe left */}
          <rect x="6" y="6" width="76" height="74" rx="8" fill="#FEF2F2" />
          <ellipse cx="44" cy="39" rx="14" ry="18" fill="#7C3AED" opacity="0.85" />
          <line x1="25" y1="22" x2="63" y2="56" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          <line x1="63" y1="22" x2="25" y2="56" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          <text x="44" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#B91C1C">שלם / חצוי לרוחב</text>

          {/* Safe right: 4 lengthwise quarters */}
          <rect x="98" y="6" width="76" height="74" rx="8" fill="#ECFDF5" />
          <g fill="#7C3AED" stroke="#DDD6FE" strokeWidth="1">
            <path d="M114 24 Q120 39 114 54 L120 54 Q125 39 120 24 Z" />
            <path d="M127 24 Q133 39 127 54 L133 54 Q138 39 133 24 Z" />
            <path d="M140 24 Q146 39 140 54 L146 54 Q151 39 146 24 Z" />
            <path d="M153 24 Q159 39 153 54 L159 54 Q164 39 159 24 Z" />
          </g>
          <text x="136" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#15803D">רבעים לאורך ✓</text>
        </svg>
        <p className="text-xs font-semibold text-brand-olive/75 leading-snug">
          חותכים תמיד <strong>לאורך לרבעים</strong> עד גיל 5 (אוכמניות: למעוך שטוח).
        </p>
      </div>

      {/* 2. Hard veggies/fruits: Carrot, Cucumber, Apple */}
      <div className="bg-brand-cream/35 border border-brand-sand/70 rounded-xl p-2.5 flex flex-col gap-2">
        <span className="text-xs font-bold text-brand-olive">גזר, מלפפון, תפוח (קשים)</span>
        <svg viewBox="0 0 180 86" role="img" aria-label="פרוסות עגולות קשות אסורות לעומת רצועה מאודה רכה או מגוררת" className="w-full h-auto rounded-lg bg-white border border-brand-sand/50">
          {/* Unsafe left: round coins */}
          <rect x="6" y="6" width="76" height="74" rx="8" fill="#FEF2F2" />
          <circle cx="32" cy="36" r="12" fill="#F97316" />
          <circle cx="56" cy="44" r="12" fill="#FB923C" />
          <line x1="18" y1="22" x2="70" y2="58" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          <text x="44" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#B91C1C">מטבעות קשים</text>

          {/* Safe right: soft steamed finger strip */}
          <rect x="98" y="6" width="76" height="74" rx="8" fill="#ECFDF5" />
          <rect x="114" y="22" width="44" height="14" rx="6" fill="#FB923C" stroke="#C2410C" strokeWidth="1" />
          <rect x="114" y="42" width="44" height="14" rx="6" fill="#F97316" stroke="#C2410C" strokeWidth="1" />
          {/* Steam waves */}
          <path d="M126 17 Q128 13 126 10 M136 17 Q138 13 136 10 M146 17 Q148 13 146 10" fill="none" stroke="#15803D" strokeWidth="1.5" strokeLinecap="round" />
          <text x="136" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#15803D">רצועה מאודה רכה ✓</text>
        </svg>
        <p className="text-xs font-semibold text-brand-olive/75 leading-snug">
          מאדים עד שנמעך בקלות בין האצבעות כרצועה, או מגררים דק מאוד.
        </p>
      </div>

      {/* 3. Nuts & Nut Butters */}
      <div className="bg-brand-cream/35 border border-brand-sand/70 rounded-xl p-2.5 flex flex-col gap-2">
        <span className="text-xs font-bold text-brand-olive">אגוזים, בוטנים וממרחים</span>
        <svg viewBox="0 0 180 86" role="img" aria-label="אגוזים שלמים אסורים לעומת ממרח מדולל ואבקה דקה" className="w-full h-auto rounded-lg bg-white border border-brand-sand/50">
          {/* Unsafe left: whole nuts */}
          <rect x="6" y="6" width="76" height="74" rx="8" fill="#FEF2F2" />
          <ellipse cx="34" cy="36" rx="9" ry="13" fill="#92400E" />
          <ellipse cx="55" cy="44" rx="10" ry="8" fill="#B45309" />
          <line x1="20" y1="22" x2="68" y2="58" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          <text x="44" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#B91C1C">שלמים / קצוצים</text>

          {/* Safe right: bowl with smooth thinned butter / fine powder */}
          <rect x="98" y="6" width="76" height="74" rx="8" fill="#ECFDF5" />
          <path d="M110 38 Q110 58 136 58 Q162 58 162 38 Z" fill="#FFFFFF" stroke="#475B4C" strokeWidth="1.8" />
          <ellipse cx="136" cy="38" rx="26" ry="7" fill="#D97706" opacity="0.75" />
          <path d="M126 37 Q136 33 146 39" fill="none" stroke="#FEF3C7" strokeWidth="2" strokeLinecap="round" />
          <text x="136" y="72" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#15803D">טחון / מדולל ✓</text>
        </svg>
        <p className="text-xs font-semibold text-brand-olive/75 leading-snug">
          אבקה דקה או חמאה חלקה מדוללת במים/דייסה. לא שלמים עד גיל 5!
        </p>
      </div>
    </div>
  </div>
);
