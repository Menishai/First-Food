import React, { useState } from 'react';
import { Check, ChevronDown, Utensils } from 'lucide-react';
import { useFoodContext } from '../../context';
import { EATING_SKILLS, TEXTURE_MILESTONES } from '../../data/milestones';
import type { EatingSkillId, TextureMilestoneId } from '../../types';

export const TexturesAndSkillsCard: React.FC = () => {
  const { activeProfile, updateActiveProfile } = useFoodContext();
  const [section, setSection] = useState<'textures' | 'skills'>('textures');
  const [isOpen, setIsOpen] = useState(true);

  const textureMap = activeProfile?.textureMilestones ?? {};
  const skillsMap = activeProfile?.eatingSkills ?? {};

  const achievedTextures = TEXTURE_MILESTONES.filter(m => textureMap[m.id]?.achieved).length;
  const achievedSkills = EATING_SKILLS.filter(s => skillsMap[s.id]?.achieved).length;

  const toggleTexture = (id: TextureMilestoneId) => {
    const current = Boolean(textureMap[id]?.achieved);
    updateActiveProfile({
      textureMilestones: {
        ...textureMap,
        [id]: { achieved: !current, at: Date.now() },
      },
    });
  };

  const toggleSkill = (id: EatingSkillId) => {
    const current = Boolean(skillsMap[id]?.achieved);
    updateActiveProfile({
      eatingSkills: {
        ...skillsMap,
        [id]: { achieved: !current, at: Date.now() },
      },
    });
  };

  return (
    <div className="bg-white rounded-xl border border-brand-sand/50 shadow-soft overflow-hidden text-right">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(open => !open)}
        className="w-full p-4 flex items-center justify-between gap-2 hover:bg-brand-cream/30 transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Utensils size={16} className="text-brand-sage shrink-0" />
          <div className="min-w-0">
            <h3 className="font-serif text-sm font-bold text-[#2D2D2D] leading-tight">
              מרקמים ומיומנויות אכילה
            </h3>
            <span className="text-xs font-semibold text-brand-olive/75">
              {achievedTextures}/{TEXTURE_MILESTONES.length} מרקמים · {achievedSkills}/{EATING_SKILLS.length} מיומנויות
            </span>
          </div>
        </div>
        <ChevronDown
          size={16}
          className={`text-brand-sage shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="px-4 pb-4 pt-1 border-t border-brand-sand/40 flex flex-col gap-3">
          {/* 2-tab pill toggle */}
          <div className="grid grid-cols-2 gap-1 bg-brand-cream/60 p-1 rounded-lg border border-brand-sand/50">
            <button
              type="button"
              aria-pressed={section === 'textures'}
              onClick={() => setSection('textures')}
              className={`py-1.5 rounded-md text-xs font-bold transition-all ${
                section === 'textures'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/75 hover:text-brand-olive'
              }`}
            >
              מרקמים ({achievedTextures}/{TEXTURE_MILESTONES.length})
            </button>
            <button
              type="button"
              aria-pressed={section === 'skills'}
              onClick={() => setSection('skills')}
              className={`py-1.5 rounded-md text-xs font-bold transition-all ${
                section === 'skills'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/75 hover:text-brand-olive'
              }`}
            >
              אכילה עצמאית ({achievedSkills}/{EATING_SKILLS.length})
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {section === 'textures'
              ? TEXTURE_MILESTONES.map(item => {
                  const done = Boolean(textureMap[item.id]?.achieved);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={done}
                      onClick={() => toggleTexture(item.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-2.5 text-right transition-all ${
                        done
                          ? 'bg-brand-on-primary-container/50 border-brand-sage/40'
                          : 'bg-brand-cream/20 border-brand-sand/60 hover:bg-brand-cream/50'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                          done
                            ? 'bg-brand-sage border-brand-sage text-white'
                            : 'bg-white border-brand-sand text-transparent'
                        }`}
                      >
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span className="text-lg shrink-0">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-brand-olive">{item.label}</span>
                          <span className="text-xs font-bold text-brand-sage bg-brand-cream px-1.5 py-0.5 rounded shrink-0">
                            {item.ageHint}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-brand-olive/75 leading-snug mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })
              : EATING_SKILLS.map(skill => {
                  const done = Boolean(skillsMap[skill.id]?.achieved);
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      aria-pressed={done}
                      onClick={() => toggleSkill(skill.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-2.5 text-right transition-all ${
                        done
                          ? 'bg-brand-on-primary-container/50 border-brand-sage/40'
                          : 'bg-brand-cream/20 border-brand-sand/60 hover:bg-brand-cream/50'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                          done
                            ? 'bg-brand-sage border-brand-sage text-white'
                            : 'bg-white border-brand-sand text-transparent'
                        }`}
                      >
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span className="text-lg shrink-0">{skill.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-brand-olive">{skill.label}</span>
                          <span className="text-xs font-bold text-brand-sage bg-brand-cream px-1.5 py-0.5 rounded shrink-0">
                            {skill.ageHint}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-brand-olive/75 leading-snug mt-0.5">
                          {skill.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
          </div>
        </div>
      )}
    </div>
  );
};
