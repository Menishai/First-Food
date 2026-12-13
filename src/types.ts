export type Category = 'ירקות' | 'פירות' | 'חלבונים' | 'אלרגנים' | 'דגנים' | 'תיבול';
export type Status = 'נעול' | 'בתהליך' | 'הושלם' | 'רגישות/תגובה';
export type Amount = 'טעימה' | 'חצי מנה' | 'מנה שלמה';
export type Reaction = 'אהב/ה' | 'ניטרלי' | 'סירב/ה' | 'תגובה אלרגית';
export type Preparation = 'מאודה' | 'מבושל' | 'טחון' | 'מעוך' | 'חי' | 'אחר';
/** Clinical allergen group, used by the doctor's report. Each tree nut is its own allergen. */
export type AllergenGroup =
  | 'peanut' | 'egg' | 'sesame' | 'milk' | 'fish' | 'gluten' | 'soy'
  | 'almond' | 'walnut' | 'cashew' | 'pistachio' | 'hazelnut';

export interface Attempt {
  id: string;
  date: string;
  amount: Amount;
  reaction: Reaction;
  preparation?: Preparation;
  notes?: string;
  photo?: string;
  /** Local time the taste was logged (HH:MM). */
  time?: string;
  /** Structured details when reaction is 'תגובה אלרגית'. */
  reactionDetails?: ReactionDetails;
  /** Last change (ms since epoch); lets cloud sync keep the newest edit. */
  updatedAt?: number;
}

export interface AllergyRisk {
  eczema?: boolean;
  foodAllergy?: boolean;
  familyHistory?: boolean;
}

export interface SupplementDay {
  vitaminD?: boolean;
  iron?: boolean;
  /** Last change (ms since epoch), so an un-tick on one device reaches the others. */
  at?: number;
}

export interface ReactionDetails {
  symptoms: string[];
  severity?: 'mild' | 'moderate' | 'severe';
  /** Minutes from eating to the first sign. */
  onsetMinutes?: number;
}

/** One clinic or home measurement. Any of the three values may be missing. */
export interface GrowthMeasurement {
  id: string;
  /** Local date (YYYY-MM-DD). */
  date: string;
  weightKg?: number;
  lengthCm?: number;
  headCm?: number;
  notes?: string;
  /** Last change (ms since epoch), for cloud sync. */
  updatedAt?: number;
}

export interface Profile {
  id: string;
  name: string;
  avatar?: string;
  birthDate?: string;
  /** For Hebrew grammar only; undefined = neutral wording. */
  sex?: 'boy' | 'girl';
  /** Week of pregnancy at birth, if born before 37 weeks; feeding stages then follow corrected age. */
  gestationalWeeks?: number;
  /** Parent-reported allergy risk factors; any of them means "plan allergens with the doctor". */
  allergyRisk?: AllergyRisk;
  /** Supplement check-offs by local date (YYYY-MM-DD). */
  supplementLog?: Record<string, SupplementDay>;
  /** Parents can hide the supplement card (e.g. if their doctor gave other advice). */
  supplementsHidden?: boolean;
  /** Weight, length and head measurements, newest first. */
  growth?: GrowthMeasurement[];
  /** Which WHO chart to use when `sex` is left neutral (growth charts differ for boys and girls). */
  chartSex?: 'boy' | 'girl';
  /** Deleted measurements (id → ms since epoch). */
  deletedGrowth?: Record<string, number>;
  foods: FoodItem[];
  /** Last change to the synced profile details (ms since epoch). */
  metaUpdatedAt?: number;
  /** Deleted tastes (id → ms since epoch), so a deletion reaches other devices. */
  deletedAttempts?: Record<string, number>;
  /** Deleted custom foods (id → ms since epoch). */
  deletedFoods?: Record<string, number>;
  reminderEnabled?: boolean;
  reminderTime?: string;
  reminderType?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  icon: string;
  category: Category;
  isAllergen: boolean;
  status: Status;
  attempts: Attempt[];
  subCategory?: string;
  recommendedPhase?: number;
  isAromaticOnly?: boolean;
  servingSuggestion?: string;
  allergenWarningAcknowledged?: boolean;
  image?: string;
  allergenGroup?: AllergenGroup;
  /** Custom foods only: last change (ms since epoch). */
  updatedAt?: number;
}
