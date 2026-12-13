import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  parseAndSanitizeBackup,
  sanitizeImportedProfile,
  sanitizeSpreadsheetCell,
} from '../utils/security';
import { initialFoods } from '../data';

describe('output escaping', () => {
  it('escapes HTML for the printed report', () => {
    expect(escapeHtml('<img src=x onerror="a">')).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;');
  });

  it('neutralises spreadsheet formulas', () => {
    expect(sanitizeSpreadsheetCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(sanitizeSpreadsheetCell('בטטה')).toBe('בטטה');
  });
});

describe('sanitizeImportedProfile', () => {
  it('keeps a valid sex value and drops an invalid one', () => {
    expect(sanitizeImportedProfile({ name: 'נועה', sex: 'girl', foods: [] }, initialFoods)?.sex).toBe('girl');
    expect(sanitizeImportedProfile({ name: 'נועה', sex: 'robot', foods: [] }, initialFoods)?.sex).toBeUndefined();
  });

  it('rejects a profile without a name', () => {
    expect(sanitizeImportedProfile({ foods: [] }, initialFoods)).toBeNull();
  });

  it('restores every built-in food even if the import lists none', () => {
    const profile = sanitizeImportedProfile({ name: 'x', foods: [] }, initialFoods);
    expect(profile?.foods.length).toBeGreaterThanOrEqual(initialFoods.length);
  });
});

describe('parseAndSanitizeBackup', () => {
  it('ignores prototype-pollution keys', () => {
    parseAndSanitizeBackup('{"__proto__":{"polluted":true},"profiles":[]}', initialFoods);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
