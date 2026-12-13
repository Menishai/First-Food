import React from 'react';
import type { BabySex } from '../utils/gender';

interface BabySexPickerProps {
  value: BabySex | undefined;
  onChange: (value: BabySex | undefined) => void;
  id?: string;
}

const OPTIONS: { value: BabySex | undefined; label: string }[] = [
  { value: 'boy', label: 'בן' },
  { value: 'girl', label: 'בת' },
  { value: undefined, label: 'ניסוח ניטרלי' },
];

/** Lets parents choose how the app addresses the baby in Hebrew. */
export const BabySexPicker: React.FC<BabySexPickerProps> = ({ value, onChange, id }) => (
  <div id={id} role="radiogroup" aria-label="איך לפנות לתינוק/ת" className="grid grid-cols-3 gap-2">
    {OPTIONS.map((option) => {
      const selected = value === option.value;
      return (
        <button
          key={option.label}
          type="button"
          role="radio"
          aria-checked={selected}
          onClick={() => onChange(option.value)}
          className={`py-2.5 rounded-xl border text-sm font-bold transition-all ${
            selected
              ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
              : 'bg-brand-cream/40 border-brand-sand text-brand-olive/80 hover:bg-brand-cream'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
