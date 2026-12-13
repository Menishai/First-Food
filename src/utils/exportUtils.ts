import { Profile, FoodItem, Status, AllergenGroup, Attempt } from '../types';
import { formatReactionDetails } from '../data/symptoms';
import { STAGES_CONFIG } from '../data/stages';
import { escapeHtml, sanitizeFilename, sanitizeSpreadsheetCell } from './security';
import { downloadXlsxWorkbook } from './xlsxBuilder';
import { REPORT_DISCLAIMER_TEXT } from '../data/legal';

const formatHebrewDate = (isoDate: string): string => {
  const parts = isoDate.split('-').map(Number);
  if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    return localDate.toLocaleDateString('he-IL');
  }
  const fallback = new Date(isoDate);
  return Number.isNaN(fallback.getTime()) ? isoDate : fallback.toLocaleDateString('he-IL');
};

/** Severity and onset (when recorded) followed by the parent's notes; symptoms already live in the notes. */
export const attemptNoteText = (a: Pick<Attempt, 'notes' | 'reactionDetails'>): string =>
  [formatReactionDetails(a.reactionDetails, { includeSymptoms: false }), a.notes || '']
    .filter(Boolean)
    .join(' · ');

const formatAttemptDate = (a: Pick<Attempt, 'date' | 'time'>): string =>
  a.time ? `${formatHebrewDate(a.date)} ${a.time}` : formatHebrewDate(a.date);

export const exportBackupJSON = (profiles: Profile[], activeProfileId: string, activeProfileName?: string): void => {
  const backupData = {
    app: 'טעימלי (TeimaLI)',
    profiles,
    activeProfileId,
    version: '2.0',
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = url;
  downloadAnchor.download = `גיבוי_טעימלי_${sanitizeFilename(activeProfileName || 'פרופיל')}.json`;
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportAllToExcel = (foods: FoodItem[], activeProfileName?: string): boolean => {
  try {
    const foodsSummaryRows = foods.map(f => [
      f.name,
      f.category,
      f.recommendedPhase ? STAGES_CONFIG[f.recommendedPhase as 1 | 2 | 3]?.label || `שלב ${f.recommendedPhase}` : 'שלב 1',
      f.isAllergen ? 'כן' : 'לא',
      f.status === 'נעול' ? 'טרם נוסה' : f.status,
      f.attempts.length,
    ]);

    const diaryLogsSorted = foods
      .flatMap(f =>
        f.attempts.map(a => ({
          rawDate: a.date,
          dateFormatted: formatAttemptDate(a),
          foodName: f.name,
          category: f.category,
          amount: a.amount,
          preparation: a.preparation || '',
          reaction: a.reaction,
          notes: attemptNoteText(a),
        }))
      )
      .sort((a, b) => b.rawDate.localeCompare(a.rawDate));

    const diaryRows = diaryLogsSorted.map(entry => [
      entry.dateFormatted,
      entry.foodName,
      entry.category,
      entry.amount,
      entry.preparation,
      entry.reaction,
      entry.notes,
    ]);

    downloadXlsxWorkbook(
      [
        {
          name: 'סיכום מזונות',
          headers: ['שם המאכל', 'קטגוריה', 'שלב מומלץ', 'אלרגן', 'סטטוס', 'מספר התנסויות'],
          rows: foodsSummaryRows,
        },
        {
          name: 'יומן טעימות',
          headers: ['תאריך', 'מאכל', 'קטגוריה', 'כמות', 'צורת הגשה', 'תגובה', 'הערות'],
          rows: diaryRows,
        },
      ],
      `טעימלי_יומן_מלא_${activeProfileName || 'פרופיל'}`
    );
    return true;
  } catch (error) {
    console.error('Failed to export all to excel', error);
    return false;
  }
};

export const exportSingleFoodToExcel = (food: FoodItem): boolean => {
  try {
    const rows = [...food.attempts]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(a => [
        formatAttemptDate(a),
        food.name,
        a.amount,
        a.preparation || '',
        a.reaction,
        attemptNoteText(a),
      ]);

    downloadXlsxWorkbook(
      [
        {
          name: food.name,
          headers: ['תאריך טעימה', 'מאכל', 'כמות', 'צורת הגשה', 'תגובה', 'הערות'],
          rows,
        },
      ],
      `טעימלי_${food.name}`
    );
    return true;
  } catch (error) {
    console.error('Failed to export food to excel', error);
    return false;
  }
};

export const exportSingleFoodToCSV = (food: FoodItem): void => {
  const quoteCsv = (val: unknown) => `"${sanitizeSpreadsheetCell(val).replace(/"/g, '""')}"`;
  const headers = ['תאריך טעימה', 'מאכל', 'כמות', 'צורת הגשה', 'תגובה', 'הערות'];
  const rows = [...food.attempts]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(a => [
      quoteCsv(formatAttemptDate(a)),
      quoteCsv(food.name),
      quoteCsv(a.amount),
      quoteCsv(a.preparation || ''),
      quoteCsv(a.reaction),
      quoteCsv(attemptNoteText(a)),
    ]);

  const csvContent = [headers.map(quoteCsv).join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `טעימלי_${sanitizeFilename(food.name)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

interface AllergenGroupMapping {
  id: AllergenGroup;
  name: string;
  searchTerms: string[];
  excludeTerms?: string[];
}

const CLINICAL_ALLERGEN_GROUPS: AllergenGroupMapping[] = [
  { id: 'peanut', name: 'בוטנים (במבה / חמאת בוטנים)', searchTerms: ['בוטנים', 'במבה', 'peanut'] },
  { id: 'egg', name: 'ביצה', searchTerms: ['ביצה', 'ביצים', 'egg'] },
  { id: 'sesame', name: 'שומשום / טחינה', searchTerms: ['שומשום', 'טחינה', 'sesame', 'tahini'] },
  {
    id: 'milk',
    name: 'חלב פרה ומוצרי חלב',
    searchTerms: ['חלב', 'גבינה', 'יוגורט', 'קוטג', 'שמנת', 'לבנה', 'milk', 'dairy', 'yogurt', 'cheese'],
  },
  {
    id: 'fish',
    name: 'דגים ומוצרי דג',
    searchTerms: ['דג', 'סלמון', 'טונה', 'בקלה', 'אמנון', 'דניס', 'לברק', 'fish', 'salmon', 'tuna'],
  },
  {
    id: 'gluten',
    name: 'חיטה וגלוטן',
    searchTerms: ['חיטה', 'גלוטן', 'פסטה', 'גריסי', 'לחם', 'כוסמין', 'שעורה', 'קוסקוס', 'סולת', 'wheat', 'gluten', 'pasta', 'barley'],
  },
  { id: 'soy', name: 'סויה / טופו', searchTerms: ['סויה', 'טופו', 'אדממה', 'soy', 'tofu'] },
  // Each tree nut is a separate allergen, so each gets its own row.
  { id: 'almond', name: 'שקדים', searchTerms: ['שקד', 'almond'] },
  { id: 'walnut', name: 'אגוזי מלך', searchTerms: ['אגוזי מלך', 'אגוז מלך', 'walnut', 'פקאן', 'pecan'] },
  { id: 'cashew', name: 'קשיו', searchTerms: ['קשיו', 'cashew'] },
  { id: 'pistachio', name: 'פיסטוק', searchTerms: ['פיסטוק', 'pistachio'] },
  { id: 'hazelnut', name: 'אגוזי לוז', searchTerms: ['לוז', 'hazelnut'] },
];

export const printMedicalPDFAll = (
  foods: FoodItem[],
  activeProfileName?: string,
  activeProfileBirthDate?: string,
  babyAge?: string | null
): boolean => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  printWindow.opener = null;

  const completedFoods = foods.filter(f => f.status === 'הושלם');
  const sensitiveFoods = foods.filter(f => f.status === 'רגישות/תגובה');
  const triedFoods = foods.filter(f => f.attempts.length > 0);

  const allAttemptsSorted = foods
    .flatMap(f => f.attempts.map(a => ({ ...a, foodName: f.name, foodIcon: f.icon, category: f.category })))
    .sort((a, b) => b.date.localeCompare(a.date));

  const safeProfileName = escapeHtml(activeProfileName || 'התינוק/ת');
  const safeBabyAge = escapeHtml(babyAge || 'לא צוין גיל');
  const safeBirthDate = escapeHtml(activeProfileBirthDate ? formatHebrewDate(activeProfileBirthDate) : 'לא צוין');
  const safeReportDate = escapeHtml(new Date().toLocaleDateString('he-IL'));

  const allergenStatusList = CLINICAL_ALLERGEN_GROUPS.map(mapping => {
    const matchedFoods = foods.filter(f => {
      // Built-in foods carry an explicit tag; custom foods fall back to name matching.
      if (f.allergenGroup) return f.allergenGroup === mapping.id;
      const lower = f.name.toLowerCase();
      const matches = mapping.searchTerms.some(term => lower.includes(term.toLowerCase()));
      const excluded = mapping.excludeTerms?.some(term => lower.includes(term.toLowerCase())) ?? false;
      return matches && !excluded;
    });

    if (matchedFoods.length === 0) {
      return {
        name: mapping.name,
        status: 'נעול' as Status,
        attemptsCount: 0,
        notes: 'טרם נוסף למאגר',
      };
    }

    let finalStatus: Status = 'נעול';
    let totalAttempts = 0;
    const combinedNotes: string[] = [];

    matchedFoods.forEach(f => {
      totalAttempts += f.attempts.length;
      if (f.status === 'רגישות/תגובה') {
        finalStatus = 'רגישות/תגובה';
      } else if (f.status === 'הושלם' && finalStatus !== 'רגישות/תגובה') {
        finalStatus = 'הושלם';
      } else if (f.status === 'בתהליך' && finalStatus === 'נעול') {
        finalStatus = 'בתהליך';
      }

      f.attempts.forEach(a => {
        const note = attemptNoteText(a);
        if (note || a.reaction !== 'ניטרלי') {
          combinedNotes.push(`${f.name}: ${a.reaction}${note ? ` (${note})` : ''}`);
        }
      });
    });

    return {
      name: mapping.name,
      status: finalStatus,
      attemptsCount: totalAttempts,
      notes: combinedNotes.length > 0 ? combinedNotes.join('; ') : 'אין הערות מיוחדות',
    };
  });

  const allergenRows = allergenStatusList
    .map(a => {
      let statusClass = 'badge-muted';
      let statusText = 'טרם נחשף';
      if (a.status === 'הושלם') {
        statusClass = 'badge-success';
        statusText = '3 טעימות ללא תגובה';
      } else if (a.status === 'רגישות/תגובה') {
        statusClass = 'badge-danger';
        statusText = 'חשד לתגובה';
      } else if (a.status === 'בתהליך') {
        statusClass = 'badge-warning';
        statusText = 'בתהליך חשיפה';
      }
      return `
        <tr>
          <td><strong>${escapeHtml(a.name)}</strong></td>
          <td><span class="badge ${statusClass}">${escapeHtml(statusText)}</span></td>
          <td style="text-align: center;">${a.attemptsCount}</td>
          <td>${escapeHtml(a.notes)}</td>
        </tr>
      `;
    })
    .join('');

  const sensitiveRows = sensitiveFoods
    .map(f => {
      const details = f.attempts
        .map(a =>
          escapeHtml(
            `[${formatAttemptDate(a)}] כמות: ${a.amount}, תגובה: ${a.reaction}${attemptNoteText(a) ? ` (${attemptNoteText(a)})` : ''}`
          )
        )
        .join('<br>');
      return `
        <tr>
          <td><strong>${escapeHtml(f.icon)} ${escapeHtml(f.name)}</strong></td>
          <td>${escapeHtml(f.category)}</td>
          <td style="text-align: center;">${f.attempts.length}</td>
          <td style="color: #b91c1c; font-weight: 600;">${details || 'לא תועדו תסמינים ספציפיים'}</td>
        </tr>
      `;
    })
    .join('');

  const phase1Count = completedFoods.filter(f => f.recommendedPhase === 1).length;
  const phase2Count = completedFoods.filter(f => f.recommendedPhase === 2).length;
  const phase3Count = completedFoods.filter(f => f.recommendedPhase === 3).length;

  const logRows = allAttemptsSorted
    .map(
      a => `
        <tr>
          <td>${escapeHtml(formatAttemptDate(a))}</td>
          <td><strong>${escapeHtml(a.foodIcon)} ${escapeHtml(a.foodName)}</strong></td>
          <td>${escapeHtml(a.category)}</td>
          <td>${escapeHtml(a.amount)}</td>
          <td>${escapeHtml(a.preparation || 'לא צוין')}</td>
          <td>
            <span class="badge ${
              a.reaction === 'אהב/ה'
                ? 'badge-success'
                : a.reaction === 'תגובה אלרגית'
                  ? 'badge-danger'
                  : a.reaction === 'סירב/ה'
                    ? 'badge-warning'
                    : 'badge-muted'
            }">${escapeHtml(a.reaction)}</span>
          </td>
          <td>${escapeHtml(attemptNoteText(a))}</td>
        </tr>
      `
    )
    .join('');

  const html = `<!doctype html>
  <html dir="rtl" lang="he">
   <head>
     <meta charset="UTF-8" />
     <title>טעימלי — דו"ח רפואי — ${safeProfileName}</title>
     <style>
       body { font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif; padding: 36px; color: #1e293b; line-height: 1.6; background-color: #fff; }
       .header { text-align: center; margin-bottom: 28px; border-bottom: 3px solid #475B4C; padding-bottom: 18px; }
       .header h1 { color: #475B4C; margin: 0; font-size: 24px; }
       .header p { color: #64748b; font-size: 13px; margin: 5px 0 0 0; font-weight: 600; }
       .meta-grid { display: grid; grid-template-cols: 1fr 1fr; gap: 12px 30px; margin-bottom: 24px; background: #f8fafc; padding: 18px; border-radius: 12px; border: 1px solid #e2e8f0; }
       .meta-item { font-size: 13px; font-weight: 700; }
       .meta-label { color: #64748b; font-weight: 500; margin-left: 5px; }
       .section-title { color: #475B4C; border-bottom: 2px solid #e2e8f0; padding-bottom: 6px; margin-top: 30px; margin-bottom: 14px; font-size: 15px; font-weight: 800; }
       .alert-sensitive { background: #fef2f2; border: 2px solid #ef4444; border-radius: 8px; padding: 16px; margin-bottom: 24px; }
       .alert-sensitive h3 { color: #b91c1c; margin: 0 0 8px 0; font-size: 15px; }
       .alert-safe { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px; margin-bottom: 24px; color: #15803d; font-size: 13px; font-weight: 600; }
       .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
       .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; border-radius: 8px; text-align: center; }
       .summary-card .val { font-size: 20px; font-weight: 800; color: #475B4C; }
       .summary-card .lbl { font-size: 10px; color: #64748b; font-weight: 700; margin-top: 2px; }
       table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
       th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: right; word-break: break-word; }
       th { background-color: #f1f5f9; color: #334155; font-weight: 700; }
       tr:nth-child(even) { background-color: #f8fafc; }
       tr { page-break-inside: avoid; }
       .badge { display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 10px; font-weight: 700; }
       .badge-success { color: #15803d; background: #dcfce7; border: 1px solid #bbf7d0; }
       .badge-danger { color: #b91c1c; background: #fecaca; border: 1px solid #fca5a5; }
       .badge-warning { color: #c2410c; background: #ffedd5; border: 1px solid #fed7aa; }
       .badge-muted { color: #64748b; background: #f1f5f9; border: 1px solid #e2e8f0; }
       .footer { margin-top: 32px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 12px; }
       @media print { body { padding: 0; } }
     </style>
   </head>
   <body>
     <div class="header">
       <h1>טעימלי — דו"ח מעקב טעימות קליני</h1>
       <p>מופק עבור רופא ילדים, אחות טיפת חלב ואלרגולוגים</p>
     </div>

     <div class="meta-grid">
       <div class="meta-item"><span class="meta-label">שם התינוק/ת:</span> ${safeProfileName}</div>
       <div class="meta-item"><span class="meta-label">גיל נוכחי:</span> ${safeBabyAge}</div>
       <div class="meta-item"><span class="meta-label">תאריך לידה:</span> ${safeBirthDate}</div>
       <div class="meta-item"><span class="meta-label">תאריך הפקת הדו"ח:</span> ${safeReportDate}</div>
     </div>

     ${
       sensitiveFoods.length > 0
         ? `
       <div class="alert-sensitive">
         <h3>⚠️ רגישויות ותגובות אלרגיות שנצפו (${sensitiveFoods.length})</h3>
         <p style="font-size: 11px; margin: 0 0 10px 0; font-weight: 600; color: #7f1d1d;">
           המזונות הבאים עוררו תגובה במהלך הטעימות. מומלץ להציג פירוט זה לרופא הילדים או לאלרגולוג.
         </p>
         <table>
           <thead>
             <tr>
               <th style="width: 20%;">מאכל</th>
               <th style="width: 15%;">קטגוריה</th>
               <th style="width: 15%; text-align: center;">מספר ניסיונות</th>
               <th style="width: 50%;">פירוט תסמינים, מועד ותגובות</th>
             </tr>
           </thead>
           <tbody>${sensitiveRows}</tbody>
         </table>
       </div>
     `
         : `
       <div class="alert-safe">
         ✔️ <strong>סטטוס רגישויות:</strong> לא דווחו תגובות אלרגיות או חשד לרגישות במהלך החשיפות שתועדו עד כה.
       </div>
     `
     }

     <h2 class="section-title">🛡️ סטטוס חשיפת 8 קבוצות האלרגנים העיקריות</h2>
     <table>
       <thead>
         <tr>
           <th style="width: 25%;">קבוצת אלרגן</th>
           <th style="width: 22%;">סטטוס חשיפה</th>
           <th style="width: 13%; text-align: center;">ניסיונות</th>
           <th style="width: 40%;">פירוט תגובות / הערות</th>
         </tr>
       </thead>
       <tbody>${allergenRows}</tbody>
     </table>

     <h2 class="section-title">📈 סיכום התקדמות</h2>
     <div class="summary-grid">
       <div class="summary-card">
         <div class="val">${triedFoods.length} / ${foods.length}</div>
         <div class="lbl">מזונות שנוסו</div>
       </div>
       <div class="summary-card">
         <div class="val">${phase1Count}</div>
         <div class="lbl">${escapeHtml(STAGES_CONFIG[1].label)} (${escapeHtml(STAGES_CONFIG[1].shortAge)})</div>
       </div>
       <div class="summary-card">
         <div class="val">${phase2Count}</div>
         <div class="lbl">${escapeHtml(STAGES_CONFIG[2].label)} (${escapeHtml(STAGES_CONFIG[2].shortAge)})</div>
       </div>
       <div class="summary-card">
         <div class="val">${phase3Count}</div>
         <div class="lbl">${escapeHtml(STAGES_CONFIG[3].label)} (${escapeHtml(STAGES_CONFIG[3].shortAge)})</div>
       </div>
     </div>

     <h2 class="section-title">🗓️ יומן טעימות כרונולוגי מלא</h2>
     ${
       allAttemptsSorted.length > 0
         ? `
       <table>
         <thead>
           <tr>
             <th style="width: 12%;">תאריך</th>
             <th style="width: 15%;">מאכל</th>
             <th style="width: 12%;">קטגוריה</th>
             <th style="width: 10%;">כמות</th>
             <th style="width: 12%;">צורת הגשה</th>
             <th style="width: 13%;">תגובה</th>
             <th style="width: 26%;">הערות ותסמינים</th>
           </tr>
         </thead>
         <tbody>${logRows}</tbody>
       </table>
     `
         : '<p style="font-size: 11px; color: #64748b; font-weight: 600;">אין טעימות מתועדות ביומן כרגע.</p>'
     }

     <div class="footer">
       <p>${escapeHtml(REPORT_DISCLAIMER_TEXT)}</p>
       <p>הופק באמצעות אפליקציית <strong>טעימלי</strong> — יומן טעימות ראשונות</p>
     </div>
   </body>
  </html>`;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    try {
      printWindow.print();
    } catch {
      // User may have closed preview window
    }
  }, 350);
  return true;
};
