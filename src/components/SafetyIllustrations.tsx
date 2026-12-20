import React from 'react';

/**
 * Clean, medically clear, 100%-offline SVG diagrams for infant choking first aid (< 1 year).
 * Unmistakable visual distinction between Prone (face-down on forearm, jaw supported, back blows)
 * and Supine (face-up on forearm, occiput supported, 2-finger chest thrusts below nipple line).
 * Text labels live in native RTL HTML headers/captions so nothing ever clips inside the SVG viewBox.
 */
export const ChokingFirstAidIllustrations: React.FC = () => (
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 my-1" aria-label="איורי עזרה ראשונה לתינוק נחנק">
    {/* Illustration 1: PRONE — 5 Back Blows */}
    <figure className="bg-red-50/40 border border-red-200 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-red-900">1. עד 5 טפיחות בין השכמות</span>
        <span className="text-[11px] font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded-full shrink-0">על הבטן</span>
      </div>
      <svg
        viewBox="0 0 240 130"
        role="img"
        aria-label="איור תנוחה על הבטן: התינוק שוכב עם הפנים כלפי מטה לאורך האמה, הראש נמוך מהחזה, כף היד תומכת בלסת, ובסיס היד השנייה טופח בין השכמות"
        className="w-full h-auto rounded-lg bg-white border border-red-100"
      >
        {/* Floor/horizon reference line showing downward head tilt */}
        <line x1="20" y1="116" x2="220" y2="116" stroke="#E5E0D8" strokeWidth="1.5" strokeDasharray="4 4" />

        {/* Caregiver forearm underneath baby's chest/belly, angled down to the left */}
        <path
          d="M214 78 L72 108 Q54 111 46 100 L52 88 L210 58 Z"
          fill="#F2D2BD"
          stroke="#B88E72"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Baby's legs straddling downward at right */}
        <path
          d="M174 58 Q196 68 206 90 Q198 96 188 90 L166 68 Z"
          fill="#DDE9DF"
          stroke="#475B4C"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Baby's torso PRONE (back arched UP toward top, belly resting ON forearm) */}
        <path
          d="M78 70 Q114 42 162 42 Q186 44 190 58 Q174 68 148 70 L84 86 Z"
          fill="#EBF2EC"
          stroke="#475B4C"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        {/* Baby's arm hanging down alongside forearm */}
        <path
          d="M96 76 L86 96"
          stroke="#475B4C"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Baby's head FACE DOWN: back of head on top, nose & chin pointing DOWN into caregiver palm */}
        <circle cx="62" cy="78" r="18" fill="#FCE5D4" stroke="#475B4C" strokeWidth="2" />
        {/* Hair tuft on top/back of skull */}
        <path d="M50 64 Q60 56 72 62" fill="none" stroke="#475B4C" strokeWidth="2" strokeLinecap="round" />
        {/* Downward-pointing nose & chin silhouette */}
        <path d="M52 88 L50 92 L56 93" fill="none" stroke="#475B4C" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        {/* Closed downward eye near bottom-left */}
        <path d="M50 82 Q53 84 56 82" fill="none" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" />

        {/* Caregiver hand cradling JAW & cheekbones from below (clearly NOT throat) */}
        <path
          d="M44 96 Q42 106 54 106 L70 100 Q72 93 64 91 L52 94 Z"
          fill="#F2D2BD"
          stroke="#B88E72"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Red target circle on UPPER BACK between shoulder blades */}
        <circle cx="118" cy="50" r="10" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" strokeDasharray="3 2" />

        {/* Heel of caregiver's striking hand + bold red downward-forward arrow */}
        <path
          d="M118 10 Q132 10 134 20 Q134 28 122 28 L108 26 Q102 22 106 14 Z"
          fill="#F2D2BD"
          stroke="#B88E72"
          strokeWidth="1.6"
        />
        <path d="M118 29 L118 44" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M111 38 L118 46 L125 38" fill="none" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

        {/* Subtle downward tilt arrow under forearm */}
        <path d="M158 102 L100 113" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M107 108 L98 113 L108 116" fill="none" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <figcaption className="text-xs font-semibold text-brand-olive/80 leading-snug">
        <strong>פנים כלפי מטה:</strong> תמיכה בלסת (לא בצוואר), ראש נמוך מהחזה, 5 טפיחות נמרצות בבסיס כף היד בין השכמות.
      </figcaption>
    </figure>

    {/* Illustration 2: SUPINE — 5 Chest Thrusts */}
    <figure className="bg-red-50/40 border border-red-200 rounded-xl p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-red-900">2. עד 5 לחיצות חזה</span>
        <span className="text-[11px] font-bold bg-red-100 text-red-800 px-2 py-0.5 rounded-full shrink-0">על הגב</span>
      </div>
      <svg
        viewBox="0 0 240 130"
        role="img"
        aria-label="איור תנוחה על הגב: התינוק שוכב עם הפנים כלפי מעלה לאורך האמה, הראש נמוך ותמוך בעורף, ושתי אצבעות לוחצות במרכז בית החזה מתחת לקו הפטמות"
        className="w-full h-auto rounded-lg bg-white border border-red-100"
      >
        {/* Floor/horizon reference line */}
        <line x1="20" y1="116" x2="220" y2="116" stroke="#E5E0D8" strokeWidth="1.5" strokeDasharray="4 4" />

        {/* Caregiver forearm supporting baby's back, angled down toward head */}
        <path
          d="M214 76 L70 108 Q50 112 42 100 L48 88 L210 56 Z"
          fill="#F2D2BD"
          stroke="#B88E72"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Baby's legs angled upward/relaxed on right */}
        <path
          d="M174 52 Q196 42 212 52 Q212 62 198 64 L172 68 Z"
          fill="#DDE9DF"
          stroke="#475B4C"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Baby's torso SUPINE (back resting on forearm, chest/belly facing UP) */}
        <path
          d="M80 76 Q116 54 166 48 Q186 48 188 62 Q170 74 142 80 L84 92 Z"
          fill="#EBF2EC"
          stroke="#475B4C"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        {/* Caregiver open hand cradling the BACK OF THE HEAD (occiput) from below */}
        <path
          d="M38 92 Q42 110 64 108 L76 98 Q72 92 60 94 L46 88 Z"
          fill="#F2D2BD"
          stroke="#B88E72"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Baby's head FACE UP: eyes, upturned nose & mouth clearly facing UP toward ceiling */}
        <circle cx="62" cy="78" r="18" fill="#FCE5D4" stroke="#475B4C" strokeWidth="2" />
        {/* Upward-facing facial features (eye, little upturned nose, open mouth) */}
        <circle cx="56" cy="71" r="1.8" fill="#475B4C" />
        <path d="M52 63 L49 60 L54 60" fill="none" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="63" cy="65" r="2.2" fill="none" stroke="#475B4C" strokeWidth="1.5" />

        {/* Subtle nipple-line indicator + Red chest thrust target just below nipple line */}
        <line x1="112" y1="60" x2="128" y2="57" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="2 2" />
        <circle cx="122" cy="63" r="9.5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" strokeDasharray="3 2" />

        {/* Two vertical caregiver fingers pressing straight down onto center of chest */}
        <rect x="114" y="10" width="7" height="30" rx="3.5" fill="#F2D2BD" stroke="#B88E72" strokeWidth="1.5" />
        <rect x="123" y="12" width="7" height="28" rx="3.5" fill="#F2D2BD" stroke="#B88E72" strokeWidth="1.5" />
        <path d="M122 42 L122 57" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
        <path d="M116 51 L122 59 L128 51" fill="none" stroke="#DC2626" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Subtle downward tilt arrow under forearm */}
        <path d="M158 102 L100 113" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M107 108 L98 113 L108 116" fill="none" stroke="#475B4C" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <figcaption className="text-xs font-semibold text-brand-olive/80 leading-snug">
        <strong>פנים כלפי מעלה:</strong> תמיכה בעורף, ראש נמוך מהחזה, 5 לחיצות בשתי אצבעות במרכז החזה מתחת לקו הפטמות.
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
