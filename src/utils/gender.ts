import type { Reaction } from '../types';

/** Baby's sex for Hebrew grammar. `undefined` means the parents chose neutral wording. */
export type BabySex = 'boy' | 'girl';

export const isBabySex = (value: unknown): value is BabySex => value === 'boy' || value === 'girl';

interface Forms {
  m: string;
  f: string;
  n: string;
}

/** Picks the masculine, feminine or neutral (slash) form. */
export const gendered = (sex: BabySex | undefined, forms: Forms): string =>
  sex === 'boy' ? forms.m : sex === 'girl' ? forms.f : forms.n;

const REACTION_FORMS: Record<Reaction, Forms> = {
  'אהב/ה': { m: 'אהב', f: 'אהבה', n: 'אהב/ה' },
  'ניטרלי': { m: 'ניטרלי', f: 'ניטרלית', n: 'ניטרלי' },
  'סירב/ה': { m: 'סירב', f: 'סירבה', n: 'סירב/ה' },
  'תגובה אלרגית': { m: 'תגובה אלרגית', f: 'תגובה אלרגית', n: 'תגובה אלרגית' },
};

/**
 * Display label for a stored reaction. The stored values stay neutral
 * ('אהב/ה' etc.) so data is the same whatever the profile's setting.
 */
export const reactionLabel = (reaction: Reaction, sex: BabySex | undefined): string =>
  gendered(sex, REACTION_FORMS[reaction] ?? { m: reaction, f: reaction, n: reaction });

/** "התינוק" / "התינוקת" / "התינוק/ת". */
export const babyNoun = (sex: BabySex | undefined): string =>
  gendered(sex, { m: 'התינוק', f: 'התינוקת', n: 'התינוק/ת' });
