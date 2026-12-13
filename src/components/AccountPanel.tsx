import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Copy,
  LogOut,
  Mail,
  RefreshCw,
  Share2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCloud } from '../cloud/CloudProvider';
import { formatInviteCode } from '../cloud/api';
import { useFoodContext } from '../context';
import { useToast } from './ToastProvider';
import { PRIVACY_POLICY_URL, TERMS_URL } from '../data/legal';
import { usePremium } from '../premium/PremiumProvider';

const card = 'bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right';
const primaryBtn =
  'w-full py-3 rounded-lg font-bold text-sm shadow-soft transition-all disabled:opacity-40 disabled:cursor-not-allowed';
const input =
  'w-full p-3 bg-brand-cream/30 border border-brand-sand/60 rounded-lg text-brand-olive font-semibold placeholder:text-brand-olive/55 focus:border-brand-sage focus:outline-none';

const formatTime = (ts?: number) =>
  ts ? new Date(ts).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }) : '';

const ConsentCheckbox: React.FC<{ checked: boolean; onChange: (v: boolean) => void }> = ({ checked, onChange }) => (
  <label className="flex items-start gap-2.5 cursor-pointer">
    <input
      type="checkbox"
      checked={checked}
      onChange={e => onChange(e.target.checked)}
      className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
    />
    <span className="text-xs font-semibold text-brand-olive leading-relaxed">
      קראתי ואני מסכים/ה ל
      <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener" className="underline font-bold">
        מדיניות הפרטיות
      </a>{' '}
      ול
      <a href={TERMS_URL} target="_blank" rel="noopener" className="underline font-bold">
        תנאי השימוש
      </a>
      , כולל שמירה בענן של המידע על התזונה והבריאות של הילדים שלי (בשרתי Google בישראל).
    </span>
  </label>
);

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
    <path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
  </svg>
);

const SignedOut: React.FC = () => {
  const cloud = useCloud();
  const [consent, setConsent] = useState(false);
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);

  const sendLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent || !email.trim()) return;
    if (await cloud.sendEmailLink(email)) setSentTo(email.trim());
  };

  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-brand-sage">
        <Cloud size={18} />
        <h3 className="font-serif font-bold text-base text-brand-olive">גיבוי וסנכרון בענן (לא חובה)</h3>
      </div>
      <ul className="list-disc list-inside text-sm text-brand-olive/80 font-semibold space-y-1">
        <li>הטעימות נשמרות גם בענן ולא הולכות לאיבוד אם הטלפון אובד או מתחלף</li>
        <li>אפשר לתעד יחד עם בן/בת הזוג, כל אחד מהטלפון שלו</li>
        <li>בלי חשבון — הכל נשאר רק במכשיר הזה, כמו היום</li>
      </ul>
      <p className="text-xs text-brand-olive/70 font-semibold">
        גיבוי ושיתוף הם חלק מ-Premium. קיבלתם הזמנה מבן/בת הזוג? ההצטרפות חינם. תמונות נשארות במכשיר בלבד בשלב זה.
      </p>

      <ConsentCheckbox checked={consent} onChange={setConsent} />

      <button
        type="button"
        disabled={!consent || cloud.busy}
        onClick={() => void cloud.signIn('google')}
        className={`${primaryBtn} bg-white border border-brand-sand text-brand-olive flex items-center justify-center gap-2`}
      >
        <GoogleMark />
        כניסה עם Google
      </button>
      {cloud.appleEnabled && (
        <button
          type="button"
          disabled={!consent || cloud.busy}
          onClick={() => void cloud.signIn('apple')}
          className={`${primaryBtn} bg-black text-white flex items-center justify-center gap-2`}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M16.37 1.43c0 1.14-.49 2.27-1.18 3.08-.74.9-1.99 1.57-2.99 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.57-2.27 1.21-2.98.8-.94 2.14-1.64 3.25-1.68.03.13.05.28.05.43zm4.56 15.71c-.03.07-.46 1.58-1.52 3.12-.94 1.34-1.94 2.71-3.43 2.71-1.52 0-1.9-.88-3.63-.88-1.7 0-2.3.91-3.67.91-1.38 0-2.33-1.26-3.43-2.8C1.97 18.38.93 15.57.93 12.92c0-4.28 2.8-6.55 5.55-6.55 1.45 0 2.68.95 3.6.95.87 0 2.22-1.01 3.9-1.01.61 0 2.89.06 4.37 2.19-.13.09-2.38 1.37-2.38 4.19 0 3.26 2.85 4.42 2.96 4.45z" />
          </svg>
          כניסה עם Apple
        </button>
      )}

      <div className="flex items-center gap-2 text-xs font-bold text-brand-olive/70">
        <span className="h-px flex-1 bg-brand-sand" />
        או במייל
        <span className="h-px flex-1 bg-brand-sand" />
      </div>

      {sentTo ? (
        <div className="p-3 rounded-lg bg-brand-cream/60 border border-brand-sand text-sm font-semibold text-brand-olive leading-relaxed">
          שלחנו קישור כניסה ל-<span dir="ltr" className="font-bold">{sentTo}</span>. פתחו אותו בטלפון הזה כדי להיכנס (בדקו
          גם בתיקיית הספאם).
          <span className="block text-xs text-brand-olive/70 mt-1">
            באייפון, אם האפליקציה שמורה במסך הבית, הקישור ייפתח ב-Safari. כדי להיכנס בתוך האפליקציה עצמה, השתמשו בכניסה עם
            Google{cloud.appleEnabled ? ' או Apple' : ''}.
          </span>
          <button type="button" onClick={() => setSentTo(null)} className="block mt-2 text-xs font-bold underline">
            שליחה לכתובת אחרת
          </button>
        </div>
      ) : (
        <form onSubmit={sendLink} className="flex flex-col gap-2">
          <label htmlFor="account-email" className="sr-only">
            כתובת מייל
          </label>
          <input
            id="account-email"
            type="email"
            dir="ltr"
            autoComplete="email"
            inputMode="email"
            required
            maxLength={120}
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="name@example.com"
            className={input}
          />
          <button
            type="submit"
            disabled={!consent || cloud.busy || !email.trim()}
            className={`${primaryBtn} bg-brand-sage text-white flex items-center justify-center gap-2`}
          >
            <Mail size={16} />
            שליחת קישור כניסה למייל
          </button>
        </form>
      )}
    </div>
  );
};

const NeedsEmail: React.FC = () => {
  const cloud = useCloud();
  const [email, setEmail] = useState('');
  return (
    <form
      className={card}
      onSubmit={e => {
        e.preventDefault();
        if (email.trim()) void cloud.finishEmailLink(email);
      }}
    >
      <h3 className="font-serif font-bold text-base text-brand-olive">השלמת הכניסה</h3>
      <p className="text-sm font-semibold text-brand-olive/80">
        פתחתם את הקישור במכשיר אחר מזה שממנו ביקשתם אותו. הקלידו שוב את כתובת המייל כדי להשלים את הכניסה.
      </p>
      <input
        type="email"
        dir="ltr"
        required
        value={email}
        onChange={e => setEmail(e.target.value)}
        placeholder="name@example.com"
        className={input}
      />
      <button type="submit" disabled={cloud.busy} className={`${primaryBtn} bg-brand-sage text-white`}>
        כניסה
      </button>
    </form>
  );
};

const NeedsConsent: React.FC = () => {
  const cloud = useCloud();
  const [consent, setConsent] = useState(false);
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-brand-sage">
        <ShieldCheck size={18} />
        <h3 className="font-serif font-bold text-base text-brand-olive">עוד צעד אחד</h3>
      </div>
      <p className="text-sm font-semibold text-brand-olive/80">
        נכנסת כ-<span dir="ltr">{cloud.user?.email}</span>. כדי להפעיל גיבוי בענן צריך את הסכמתך.
      </p>
      <ConsentCheckbox checked={consent} onChange={setConsent} />
      <button
        type="button"
        disabled={!consent || cloud.busy}
        onClick={() => void cloud.giveConsent()}
        className={`${primaryBtn} bg-brand-sage text-white`}
      >
        אישור והפעלת הגיבוי
      </button>
      <button
        type="button"
        onClick={() => void cloud.signOut({ wipeLocal: false })}
        className="text-xs font-bold text-brand-olive/70 underline self-start"
      >
        התנתקות
      </button>
    </div>
  );
};

const SyncLine: React.FC = () => {
  const { sync, family, syncNow, retry } = useCloud();
  if (!family) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm font-semibold text-red-800">
        <span className="flex items-center gap-1.5">
          <CloudOff size={16} /> לא הצלחנו להתחבר לגיבוי.
        </span>
        <button type="button" onClick={retry} className="text-xs font-bold underline">
          נסו שוב
        </button>
      </div>
    );
  }
  const state = sync?.state ?? 'starting';
  const text =
    state === 'synced'
      ? `מגובה ומסונכרן${sync?.lastSyncedAt ? ` · ${formatTime(sync.lastSyncedAt)}` : ''}`
      : state === 'offline'
        ? 'אין חיבור — השינויים יישמרו בענן כשהחיבור יחזור'
        : state === 'error'
          ? 'הסנכרון נכשל. ננסה שוב בעוד רגע.'
          : 'מסנכרן…';
  const tone = state === 'synced' ? 'text-brand-sage' : state === 'error' ? 'text-red-800' : 'text-brand-olive/80';
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={`flex items-center gap-1.5 text-sm font-bold ${tone}`} role="status">
        {state === 'offline' || state === 'error' ? <CloudOff size={16} /> : <Cloud size={16} />}
        {text}
      </span>
      <button
        type="button"
        onClick={syncNow}
        aria-label="סנכרון עכשיו"
        className="w-9 h-9 flex items-center justify-center rounded-full border border-brand-sand text-brand-olive/80 shrink-0"
      >
        <RefreshCw size={15} />
      </button>
    </div>
  );
};

const FamilyCard: React.FC = () => {
  const cloud = useCloud();
  const premium = usePremium();
  const { activeProfile } = useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const [invite, setInvite] = useState<{ code: string; expiresAt: number } | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const family = cloud.family;
  if (!family || !cloud.user) return null;
  const isOwner = family.ownerUid === cloud.user.uid;

  const shareText = invite
    ? `הצטרפו אליי ליומן הטעימות של ${activeProfile?.name || 'התינוק/ת'} בטעימלי: פתחו את האפליקציה ← פרופיל ← חשבון, היכנסו והקלידו את הקוד ${formatInviteCode(invite.code)} (בתוקף ל-48 שעות). ${window.location.origin}`
    : '';

  const share = async () => {
    if (!invite) return;
    if (navigator.share) {
      try {
        await navigator.share({ text: shareText });
        return;
      } catch {
        // Cancelled: fall through to WhatsApp.
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, '_blank', 'noopener');
  };

  const copy = async () => {
    if (!invite) return;
    try {
      await navigator.clipboard.writeText(formatInviteCode(invite.code));
      showToast('הקוד הועתק', { type: 'success' });
    } catch {
      showToast('לא הצלחנו להעתיק. אפשר להקליד את הקוד ידנית.', { type: 'warning' });
    }
  };

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const ok = await confirmDialog({
      title: 'הצטרפות למשפחה',
      message:
        'הטעימות שבמכשיר הזה יתווספו ליומן המשותף, וכל בני המשפחה יוכלו לראות ולערוך אותן. תינוק עם אותו שם יאוחד לפרופיל אחד.',
      confirmLabel: 'הצטרפות',
    });
    if (ok && (await cloud.joinFamily(joinCode))) setJoinCode('');
  };

  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-brand-sage">
        <Users size={18} />
        <h3 className="font-serif font-bold text-base text-brand-olive">שיתוף עם בן/בת הזוג</h3>
      </div>

      <ul className="flex flex-col gap-1.5">
        {family.members.map(m => (
          <li key={m.uid} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex flex-col min-w-0">
              <span className="font-bold text-brand-olive truncate">
                {m.name}
                {m.uid === cloud.user!.uid ? ' (את/ה)' : ''}
                {m.isOwner ? ' · מנהל/ת' : ''}
              </span>
              {m.email && (
                <span dir="ltr" className="text-xs font-semibold text-brand-olive/70 truncate text-right">
                  {m.email}
                </span>
              )}
            </span>
            {isOwner && m.uid !== cloud.user!.uid && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmDialog({
                    title: `להסיר את ${m.name}?`,
                    message: 'הוא/היא לא יראו יותר את היומן המשותף. הנתונים שכבר במכשיר שלהם יישארו אצלם.',
                    confirmLabel: 'הסרה',
                    destructive: true,
                  });
                  if (ok) await cloud.removeMember(m.uid);
                }}
                className="text-xs font-bold text-red-800 underline shrink-0"
              >
                הסרה
              </button>
            )}
          </li>
        ))}
      </ul>

      {invite ? (
        <div className="p-3 rounded-lg bg-brand-cream/60 border border-brand-sand flex flex-col gap-2">
          <span className="text-xs font-bold text-brand-olive/70">קוד הזמנה (בתוקף 48 שעות):</span>
          <span dir="ltr" className="text-2xl font-extrabold tracking-widest text-brand-olive text-center">
            {formatInviteCode(invite.code)}
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void copy()}
              className="py-2.5 rounded-lg border border-brand-sand bg-white text-xs font-bold text-brand-olive flex items-center justify-center gap-1.5"
            >
              <Copy size={14} /> העתקה
            </button>
            <button
              type="button"
              onClick={() => void share()}
              className="py-2.5 rounded-lg bg-brand-sage text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Share2 size={14} /> שליחה
            </button>
          </div>
        </div>
      ) : (
        family.members.length < 6 && (
          <button
            type="button"
            disabled={cloud.busy}
            onClick={async () => {
              // Inviting is part of Premium; the partner joins free.
              if (!premium.requirePremium('cloud')) return;
              setInvite(await cloud.createInvite());
            }}
            className={`${primaryBtn} bg-brand-sage text-white flex items-center justify-center gap-2`}
          >
            <UserPlus size={16} />
            הזמנת בן/בת הזוג
          </button>
        )
      )}

      <form onSubmit={join} className="flex flex-col gap-2 border-t border-brand-sand/50 pt-3">
        <label htmlFor="join-code" className="text-xs font-bold text-brand-olive/70">
          קיבלתם קוד מבן/בת הזוג?
        </label>
        <div className="flex gap-2">
          <input
            id="join-code"
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={12}
            value={joinCode}
            onChange={e => setJoinCode(e.target.value)}
            placeholder="ABCD-EFGH"
            className={`${input} text-center tracking-widest`}
          />
          <button
            type="submit"
            disabled={cloud.busy || !joinCode.trim()}
            className="px-4 rounded-lg bg-brand-sage text-white text-sm font-bold shrink-0 disabled:opacity-40"
          >
            הצטרפות
          </button>
        </div>
      </form>

      {!isOwner && (
        <button
          type="button"
          onClick={async () => {
            const ok = await confirmDialog({
              title: 'לצאת מהמשפחה המשותפת?',
              message: 'הנתונים שבמכשיר הזה יישארו אצלך ויגובו בחשבון שלך בלבד.',
              confirmLabel: 'יציאה',
              destructive: true,
            });
            if (ok) await cloud.leaveFamily();
          }}
          className="text-xs font-bold text-brand-olive/70 underline self-start"
        >
          יציאה מהמשפחה המשותפת
        </button>
      )}
    </div>
  );
};

const SignedIn: React.FC = () => {
  const cloud = useCloud();
  const premium = usePremium();
  const { confirmDialog } = useToast();

  const askWipeLocal = () =>
    confirmDialog({
      title: 'למחוק גם מהמכשיר הזה?',
      message: 'אם זה מכשיר משותף או שאינו שלך, מומלץ למחוק. אחרת אפשר להשאיר את הנתונים כאן.',
      confirmLabel: 'כן, למחוק מהמכשיר',
      cancelLabel: 'להשאיר במכשיר',
      destructive: true,
    });

  return (
    <>
      <div className={card}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-bold text-brand-olive/70">מחובר/ת כ-</span>
            <span dir="ltr" className="text-sm font-bold text-brand-olive truncate text-right">
              {cloud.user?.email || cloud.user?.displayName}
            </span>
          </div>
          <button
            type="button"
            disabled={cloud.busy}
            onClick={async () => {
              const ok = await confirmDialog({
                title: 'להתנתק מהחשבון?',
                message: 'הגיבוי והסנכרון ייעצרו במכשיר הזה. הנתונים בענן נשמרים.',
                confirmLabel: 'התנתקות',
              });
              if (!ok) return;
              const wipeLocal = await askWipeLocal();
              await cloud.signOut({ wipeLocal });
            }}
            className="flex items-center gap-1 text-xs font-bold text-brand-olive/80 border border-brand-sand rounded-lg px-3 py-2 shrink-0"
          >
            <LogOut size={14} /> התנתקות
          </button>
        </div>
        {cloud.cloudAllowed ? (
          <>
            <SyncLine />
            <p className="text-xs text-brand-olive/70 font-semibold">תמונות נשארות במכשיר בלבד ואינן מגובות בענן בשלב זה.</p>
          </>
        ) : (
          <div className="p-3 rounded-lg bg-brand-cream/60 border border-brand-sand flex flex-col gap-2">
            <p className="text-sm font-bold text-brand-olive flex items-center gap-1.5">
              <CloudOff size={16} /> הגיבוי והסנכרון כבויים
            </p>
            <p className="text-xs font-semibold text-brand-olive/80 leading-relaxed">
              גיבוי בענן ושיתוף הם חלק מ-Premium. הנתונים שלכם נשמרים במכשיר כרגיל. קיבלתם קוד מבן/בת הזוג? הצטרפו
              למטה בחינם.
            </p>
            <button
              type="button"
              onClick={() => premium.openPaywall('cloud')}
              className="self-start px-4 py-2 rounded-lg bg-brand-sage text-white text-xs font-bold"
            >
              מה כולל Premium
            </button>
          </div>
        )}
      </div>

      <FamilyCard />

      <div className={`${card} border-red-200`}>
        <h3 className="font-serif font-bold text-sm text-red-900">מחיקת החשבון</h3>
        <p className="text-xs font-semibold text-brand-olive/80 leading-relaxed">
          מוחקת את החשבון ואת הנתונים שלך מהענן לצמיתות. אם יש בני משפחה נוספים, היומן המשותף נשאר אצלם.
        </p>
        <button
          type="button"
          disabled={cloud.busy}
          onClick={async () => {
            const ok = await confirmDialog({
              title: 'למחוק את החשבון?',
              message:
                'החשבון יימחק לצמיתות, וכך גם הנתונים בענן (אלא אם בני משפחה נוספים משתמשים ביומן המשותף). אי אפשר לבטל את הפעולה.',
              confirmLabel: 'מחיקת החשבון',
              destructive: true,
            });
            if (!ok) return;
            const wipeLocal = await askWipeLocal();
            await cloud.deleteAccount({ wipeLocal });
          }}
          className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-red-300 text-red-800 text-sm font-bold"
        >
          <Trash2 size={15} /> מחיקת החשבון
        </button>
      </div>
    </>
  );
};

/** Settings → Account: optional sign-in, cloud backup and family sharing. */
export const AccountPanel: React.FC = () => {
  const cloud = useCloud();
  if (!cloud.configured) return null;
  return (
    <div className="flex flex-col gap-4">
      {cloud.phase === 'loading' && (
        <div className={card} aria-busy="true">
          <span className="text-sm font-bold text-brand-olive/80 flex items-center gap-2">
            <RefreshCw size={16} className="animate-spin" /> מתחברים לחשבון…
          </span>
        </div>
      )}
      {cloud.phase === 'signed-out' && <SignedOut />}
      {cloud.phase === 'needs-email' && <NeedsEmail />}
      {cloud.phase === 'needs-consent' && <NeedsConsent />}
      {cloud.phase === 'ready' && <SignedIn />}
    </div>
  );
};
