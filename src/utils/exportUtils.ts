import { Profile, FoodItem, Attempt } from '../types';
import { extractAttemptSymptomsAndNotes, formatReactionDetails } from '../data/symptoms';
import { STAGES_CONFIG } from '../data/stages';
import { sanitizeFilename, sanitizeSpreadsheetCell } from './security';
import { deliverFile } from '../native/files';
import { downloadXlsxWorkbook } from './xlsxBuilder';
import { buildBackupZipBlob } from './zipBackup';

const formatHebrewDate = (isoDate: string): string => {
  const parts = isoDate.split('-').map(Number);
  if (parts.length === 3 && parts.every(n => !Number.isNaN(n))) {
    const localDate = new Date(parts[0], parts[1] - 1, parts[2]);
    return localDate.toLocaleDateString('he-IL');
  }
  const fallback = new Date(isoDate);
  return Number.isNaN(fallback.getTime()) ? isoDate : fallback.toLocaleDateString('he-IL');
};

/** Severity, onset and symptoms (when recorded) followed by the parent's free-text notes, without duplication. */
export const attemptNoteText = (
  a: Pick<Attempt, 'notes' | 'reactionDetails'> & Partial<Pick<Attempt, 'reaction'>>
): string => {
  const { symptoms, notes } = extractAttemptSymptomsAndNotes(a);
  const detailsText = a.reactionDetails
    ? formatReactionDetails({ ...a.reactionDetails, symptoms }, { includeSymptoms: symptoms.length > 0 })
    : symptoms.length > 0
      ? symptoms.join(', ')
      : '';
  return [detailsText, notes].filter(Boolean).join(' · ');
};

const formatAttemptDate = (a: Pick<Attempt, 'date' | 'time'>): string =>
  a.time ? `${formatHebrewDate(a.date)} ${a.time}` : formatHebrewDate(a.date);

export const exportBackupJSON = (profiles: Profile[], activeProfileId: string, activeProfileName?: string): Promise<boolean> => {
  const backupData = {
    app: 'טעימלי (TeimaLI)',
    profiles,
    activeProfileId,
    version: '2.0',
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json;charset=utf-8' });
  return deliverFile(blob, `גיבוי_טעימלי_${sanitizeFilename(activeProfileName || 'פרופיל')}.json`, 'גיבוי טעימלי');
};

/**
 * Exports all profiles plus attempt photos as a portable uncompressed ZIP archive
 * (`backup.json` + `photos/<id>.jpg`), enforcing the exact same limits as restore
 * so every exported file is guaranteed to be restorable.
 */
export const exportBackupZip = async (
  profiles: Profile[],
  activeProfileId: string,
  activeProfileName?: string
): Promise<{
  delivered: boolean;
  totalPhotos: number;
  includedPhotos: number;
  omittedPhotos: number;
  omittedReason?: 'archive-too-large' | 'too-many-entries' | 'photo-too-large' | 'invalid-photo';
}> => {
  const { blob, summary } = buildBackupZipBlob(profiles, activeProfileId);
  const delivered = await deliverFile(
    blob,
    `גיבוי_טעימלי_${sanitizeFilename(activeProfileName || 'פרופיל')}.zip`,
    'גיבוי טעימלי'
  );
  return { delivered, ...summary };
};

export const exportAllToExcel = async (foods: FoodItem[], activeProfileName?: string): Promise<boolean> => {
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

    return await downloadXlsxWorkbook(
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
  } catch (error) {
    console.error('Failed to export all to excel', error);
    return false;
  }
};

export const exportSingleFoodToExcel = async (food: FoodItem): Promise<boolean> => {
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

    return await downloadXlsxWorkbook(
      [
        {
          name: food.name,
          headers: ['תאריך טעימה', 'מאכל', 'כמות', 'צורת הגשה', 'תגובה', 'הערות'],
          rows,
        },
      ],
      `טעימלי_${food.name}`
    );
  } catch (error) {
    console.error('Failed to export food to excel', error);
    return false;
  }
};

export const exportSingleFoodToCSV = (food: FoodItem): Promise<boolean> => {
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
  return deliverFile(blob, `טעימלי_${sanitizeFilename(food.name)}.csv`, food.name);
};
