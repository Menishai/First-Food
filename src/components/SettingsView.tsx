import React, { useState, useRef } from 'react';
import { Camera, Info, Award, SlidersHorizontal, FileText, Cloud } from 'lucide-react';
import { useFoodContext } from '../context';
import { getBabyAge } from '../utils/babyUtils';
import { babyNoun } from '../utils/gender';
import { compressImage } from '../utils/security';
import { isCloudAvailable } from '../cloud/config';
import { OPEN_ACCOUNT_TAB_KEY, readFlag, writeFlag } from '../cloud/localState';
import { PremiumCard } from './PremiumCard';
import { AccountPanel } from './AccountPanel';
import { ProgressPanel } from './settings/ProgressPanel';
import { ProfilePanel } from './settings/ProfilePanel';
import { DataPanel } from './settings/DataPanel';
import { useToast } from './ToastProvider';

interface SettingsViewProps {
  setIsGuidelinesOpen: (open: boolean) => void;
  onOpenNotifications?: () => void;
}

type ProfileSubTab = 'progress' | 'profile' | 'account' | 'data';

export const SettingsView: React.FC<SettingsViewProps> = ({ setIsGuidelinesOpen, onOpenNotifications }) => {
  const { activeProfile, updateActiveProfile, foods } = useFoodContext();
  const { showToast } = useToast();

  const cloudConfigured = isCloudAvailable();
  // After an email sign-in link (or a deep link), open the account tab.
  const [subTab, setSubTab] = useState<ProfileSubTab>(() => {
    if (cloudConfigured && readFlag(OPEN_ACCOUNT_TAB_KEY)) {
      writeFlag(OPEN_ACCOUNT_TAB_KEY, null);
      return 'account';
    }
    return 'progress';
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const compressed = await compressImage(file, 256, 0.8);
      updateActiveProfile({ avatar: compressed });
      showToast('תמונת הפרופיל עודכנה בהצלחה!', { type: 'success' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בטעינת התמונה';
      showToast(msg, { type: 'error' });
    }
  };

  const babyAge = getBabyAge(activeProfile?.birthDate, activeProfile?.sex);
  const babyLabel = babyNoun(activeProfile?.sex);

  // Earliest tasting date if any
  const allDates = foods.flatMap(f => f.attempts.map(a => a.date)).sort();
  const firstTastingDate = allDates[0]
    ? new Date(
        Number(allDates[0].slice(0, 4)),
        Number(allDates[0].slice(5, 7)) - 1,
        Number(allDates[0].slice(8, 10))
      ).toLocaleDateString('he-IL')
    : null;

  return (
    <div className="flex flex-col gap-3.5 duration-500">
      {/* Compact Horizontal Profile Header Card (no date clipping!) */}
      <div className="bg-white rounded-xl p-3.5 border border-brand-sand/50 shadow-soft flex items-center gap-3 text-right">
        <button
          type="button"
          className="w-14 h-14 bg-brand-cream rounded-full flex items-center justify-center relative group cursor-pointer overflow-hidden border border-brand-sand/60 shadow-soft shrink-0"
          onClick={() => fileInputRef.current?.click()}
          aria-label="החלפת תמונת פרופיל"
        >
          {activeProfile?.avatar ? (
            <img src={activeProfile.avatar} alt={activeProfile.name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl text-brand-sage">👶</span>
          )}
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="text-white" size={16} />
          </div>
          <span className="absolute bottom-0 left-0 w-5 h-5 rounded-full bg-brand-sage text-white flex items-center justify-center border border-white shadow-sm">
            <Camera size={10} />
          </span>
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleAvatarChange}
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
        />

        <div className="flex-1 min-w-0">
          <h2 className="font-serif text-lg font-bold text-[#2D2D2D] truncate leading-tight">
            המסע של {activeProfile?.name || babyLabel}
          </h2>
          <p className="text-xs font-bold text-brand-olive/75 mt-0.5 leading-snug">
            <span>{babyAge || 'גיל לא מוגדר'}</span>
            {firstTastingDate && <span className="inline-block mr-1">• החל מ-{firstTastingDate}</span>}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsGuidelinesOpen(true)}
          className="text-xs font-bold bg-brand-cream text-brand-sage px-3 py-2 rounded-lg border border-brand-sand flex items-center gap-1 active:scale-95 transition-all shadow-soft shrink-0"
        >
          <Info size={13} />
          <span>הנחיות</span>
        </button>
      </div>

      <PremiumCard />

      {/* Segmented Switcher */}
      <div
        className={`grid ${cloudConfigured ? 'grid-cols-4' : 'grid-cols-3'} gap-1 bg-white p-1 rounded-xl border border-brand-sand/50 shadow-soft`}
        role="tablist"
        aria-label="תתי לשוניות פרופיל"
      >
        {[
          { id: 'progress' as const, label: 'הישגים', icon: Award },
          { id: 'profile' as const, label: cloudConfigured ? 'פרופיל' : 'פרופיל ותזכורות', icon: SlidersHorizontal },
          ...(cloudConfigured ? [{ id: 'account' as const, label: 'חשבון', icon: Cloud }] : []),
          { id: 'data' as const, label: cloudConfigured ? 'דוחות' : 'דוחות וגיבוי', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center justify-center gap-1 py-2.5 px-1 rounded-lg text-xs font-bold transition-all ${
                isActive
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/75 hover:text-brand-olive hover:bg-brand-cream/60'
              }`}
            >
              <Icon size={13} className="shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'progress' && <ProgressPanel />}
      {subTab === 'profile' && (
        <ProfilePanel cloudConfigured={cloudConfigured} onOpenNotifications={onOpenNotifications} />
      )}
      {subTab === 'account' && cloudConfigured && <AccountPanel />}
      {subTab === 'data' && <DataPanel cloudConfigured={cloudConfigured} />}
    </div>
  );
};
