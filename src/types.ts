export type Category = 'ירקות' | 'פירות' | 'חלבונים' | 'אלרגנים' | 'דגנים' | 'תיבול';
export type Status = 'נעול' | 'בתהליך' | 'הושלם' | 'רגישות/תגובה';
export type Amount = 'טעימה' | 'חצי מנה' | 'מנה שלמה';
export type Reaction = 'אהב/ה' | 'ניטרלי' | 'סירב/ה' | 'תגובה אלרגית';
export type Preparation = 'מאודה' | 'מבושל' | 'טחון' | 'מעוך' | 'חי' | 'אחר';
export type FeedingStyle = 'purees' | 'blw' | 'mixed';
export type TextureMilestoneId =
  | 'smooth_puree'
  | 'mashed_lumpy'
  | 'soft_strips_blw'
  | 'soft_cubes_pincer'
  | 'family_food';
export type EatingSkillId =
  | 'open_cup'
  | 'straw_cup'
  | 'self_spoon'
  | 'pincer_grasp'
  | 'independent_meal';

export interface MilestoneEntry {
  achieved: boolean;
  /** Last change (ms since epoch), so ticks and un-ticks sync LWW across devices. */
  at: number;
}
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
  /** Last change for vitamin D (ms since epoch), used for display time and per-supplement LWW sync. */
  vitaminDAt?: number;
  /** Last change for iron (ms since epoch), used for display time and per-supplement LWW sync. */
  ironAt?: number;
  /** Day-level last change (ms since epoch), kept for backward compatibility with older clients. */
  at?: number;
}

export interface ReactionDetails {
  symptoms: string[];
  severity?: 'mild' | 'moderate' | 'severe';
  /** Minutes from eating to the first sign. */
  onsetMinutes?: number;
}

/** Device-local notification & reminder settings (never synced to Firestore). */
export interface NotificationPreferences {
  /** Generic lock-screen copy (hides baby's name and allergen/food names). */
  privateLockScreen?: boolean;
  /** Unified iron + vitamin D reminder by default, with optional split into two times. */
  supplements?: {
    enabled: boolean;
    /** Unified time (HH:MM), or Iron time when `split` is true. */
    time: string;
    split?: boolean;
    /** Separate Vitamin D time (HH:MM) when `split` is true. */
    vitaminDTime?: string;
    /** Skip today's reminder once already marked in supplementLog (default true). */
    skipIfLoggedToday?: boolean;
  };
  /** Daily feeding / taste-log reminder (replaces legacy reminderEnabled/Time/Type). */
  dailyFeeding?: {
    enabled: boolean;
    time: string;
    type: 'both' | 'tastes' | 'log';
    /** Skip today's 'log' reminder once any taste is logged today (default true). */
    skipIfLoggedToday?: boolean;
  };
  /** Allergen observation watch settings (enabled by default; 120 or 180 minutes). */
  allergenWatch?: {
    enabled: boolean;
    durationMinutes: 120 | 180;
  };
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
  /** Preemies (< 37w): pediatrician prescribed iron before 4 months (synced to cloud so both parents see it). */
  earlyIronPrescribed?: boolean;
  /** Parent-reported allergy risk factors; any of them means "plan allergens with the doctor". */
  allergyRisk?: AllergyRisk;
  /** Parent confirmed the pediatrician approved introducing allergens despite reported risk factors. */
  allergyRiskDoctorApproved?: boolean;
  /** Supplement check-offs by local date (YYYY-MM-DD). */
  supplementLog?: Record<string, SupplementDay>;
  /** Parents can hide the supplement card (e.g. if their doctor gave other advice). */
  supplementsHidden?: boolean;
  /** Preferred feeding approach — highlights matching prep guidance (purees / BLW / mixed). */
  feedingStyle?: FeedingStyle;
  /** Achieved food texture milestones (LWW synced per key). */
  textureMilestones?: Partial<Record<TextureMilestoneId, MilestoneEntry>>;
  /** Achieved self-feeding motor skills (LWW synced per key). */
  eatingSkills?: Partial<Record<EatingSkillId, MilestoneEntry>>;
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
  /** Device-local modular notification preferences (preserved across cloud syncs). */
  notificationPrefs?: NotificationPreferences;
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
  /** Parent marked that the baby already ate this food before using TeimaLI. */
  introducedPrior?: boolean;
  /** Timestamp (ms since epoch) of the last change to `introducedPrior`, for LWW sync. */
  introducedPriorAt?: number;
  image?: string;
  allergenGroup?: AllergenGroup;
  /** Custom foods only: last change (ms since epoch). */
  updatedAt?: number;
}
