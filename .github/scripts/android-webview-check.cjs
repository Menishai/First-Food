// Drives the debug app on the emulator through its web view (Playwright's Android support).
// Run by .github/workflows/native-build.yml after the APK is installed. Screens go to ./launch-check/.
const { _android: android } = require('playwright');
const fs = require('fs');

const OUT = 'launch-check';
const PKG = 'com.teimali.app';
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + String(extra).slice(0, 200) : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const [device] = await android.devices();
  const shell = async cmd => (await device.shell(cmd)).toString();
  const shot = name => device.screenshot({ path: `${OUT}/${name}.png` });
  const focusedWindow = async () => ((await shell('dumpsys window')).split('\n').find(l => l.includes('mCurrentFocus')) || '').trim();
  // Taps "Allow" on Android's permission dialog, if one is showing. Returns what it found.
  const allowSystemDialog = async () => {
    const focus = await focusedWindow();
    if (!/permissioncontroller|GrantPermissions/i.test(focus)) return focus;
    await shell('uiautomator dump /sdcard/perm.xml');
    const xml = await shell('cat /sdcard/perm.xml');
    const node = (xml.match(/<node[^>]*>/g) || []).find(n => /permission_allow_button|text="Allow"/.test(n));
    const b = node && node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (!b) return focus + ' (no Allow button found)';
    await shell(`input tap ${(+b[1] + +b[3]) >> 1} ${(+b[2] + +b[4]) >> 1}`);
    return focus + ' (tapped Allow)';
  };

  await shell(`am force-stop ${PKG}`);
  await shell(`am start -W -n ${PKG}/.MainActivity`);
  const webview = await device.webView({ pkg: PKG }, { timeout: 90000 });
  const page = await webview.page();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(`${m.text()} [${m.location()?.url || ''}]`); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const has = async (text, timeout = 8000) => page.getByText(text, { exact: false }).first().waitFor({ timeout }).then(() => true, () => false);

  const step = async (name, fn) => {
    try { await fn(); } catch (e) {
      check(`step "${name}" ran`, false, e.message.split('\n')[0]);
      const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 600)).catch(() => '');
      console.log(`--- screen text after "${name}" failed: ${text}`);
      await shot(`fail-${name}`).catch(() => {});
    }
  };

  await step('onboarding', async () => {
  // 1. First launch: onboarding with the disclaimer
  check('first screen shows onboarding', await has('ברוכים הבאים לטעימלי', 60000));
  await shot('1-onboarding');
  const onboarding = page.getByRole('dialog', { name: 'ברוכים הבאים לטעימלי' });
  const consent = onboarding.getByRole('checkbox');
  for (let attempt = 0; attempt < 4 && !(await consent.isChecked()); attempt++) {
    await sleep(1000); // let the opening animation settle
    await onboarding.getByText('קראתי והבנתי').click().catch(() => {});
  }
  check('disclaimer accepted', await consent.isChecked());
  await onboarding.getByRole('button', { name: /דלג בינתיים/ }).click();
  check('home screen after onboarding', await has('מסע הטעימות'));
  check('no service worker in the app', (await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.() || []).length)) === 0);
  check('native-app class is set', await page.evaluate(() => document.documentElement.classList.contains('native-app') || document.body.classList.contains('native-app')));
  await shot('2-home');
  });

  await step('guide', async () => {
  // 2. A Premium guide is locked; a basic one is open
  await page.evaluate(() => { location.hash = '#/home/food/f6'; });
  await sleep(1200);
  await page.getByRole('button', { name: 'פרטי המאכל', exact: true }).click().catch(() => {});
  check('broccoli guide locked', await has('ב-Premium'));
  await shot('3-locked-guide');
  });

  await step('paywall', async () => {
  // 3. Paywall from Settings; the Android back button closes it
  await page.evaluate(() => { location.hash = '#/settings'; });
  await sleep(1200);
  await page.getByRole('button', { name: /Premium/ }).first().click();
  check('paywall opens', await page.locator('[data-paywall-open]').waitFor({ timeout: 8000 }).then(() => true, () => false));
  check('paywall says purchases are not set up in this build', await has('הרכישה עדיין לא זמינה'));
  await shot('4-paywall');
  await shell('input keyevent 4');
  await sleep(1000);
  check('back button closes the paywall', (await page.locator('[data-paywall-open]').count()) === 0);
  check('app still open after back', (await shell(`pidof ${PKG}`)).trim() !== '');
  });

  await step('reminder', async () => {
  // 4. Daily reminder scheduled by the phone
  await page.evaluate(() => { location.hash = '#/settings'; });
  await sleep(800);
  await page.getByRole('tab', { name: /פרופיל/ }).click();
  // The reminder card is the innermost white card around its heading.
  const card = page.locator('div.shadow-soft', { has: page.getByRole('heading', { name: 'תזכורות יומיות', exact: true }) }).last();
  const toggle = card.getByRole('checkbox').first();
  // The switch is a visually hidden input; a DOM click is what a tap on its label does.
  if (!(await toggle.isChecked())) await toggle.evaluate(el => el.click());
  check('reminder switch on', await toggle.isChecked());
  await page.getByRole('button', { name: 'שמירת תזכורת' }).click();
  await sleep(2500);
  const dialog = await allowSystemDialog();
  console.log('window after saving the reminder:', dialog);
  check('notification permission asked by Android', /tapped Allow/.test(dialog), dialog);
  check('reminder saved', await has('תזכורת יומית נקבעה'));
  const alarms = await shell('dumpsys alarm');
  check('alarm registered with Android', alarms.includes(PKG));
  await shot('5-reminder');
  });

  await step('report', async () => {
  // 5. Basic PDF report → file in the app's cache + share sheet
  await page.evaluate(() => { location.hash = '#/settings'; });
  await sleep(800);
  await page.getByRole('tab', { name: /דוחות/ }).click();
  await page.getByRole('button', { name: 'דו"ח בסיסי' }).click();
  // The emulator draws without a GPU, so this is much slower than on a phone. Wait up to 2 minutes.
  const started = Date.now();
  let cache = '';
  while (Date.now() - started < 120000) {
    await sleep(2000);
    cache = await shell(`run-as ${PKG} ls -R cache`).catch(e => String(e));
    if (/\.pdf/.test(cache)) break;
  }
  console.log(`report file after ${Math.round((Date.now() - started) / 1000)} s`);
  await sleep(2500);
  await shot('6-share-sheet');
  check('PDF written for sharing', /\.pdf/.test(cache), cache.split('\n').filter(l => l.includes('.pdf')).join(' '));
  const focus = (await shell('dumpsys window')).split('\n').find(l => l.includes('mCurrentFocus')) || '';
  const sheetOpen = !focus.includes('com.teimali.app.MainActivity');
  check('share sheet opened', sheetOpen, focus.trim());
  if (sheetOpen) { await shell('input keyevent 4'); await sleep(1500); }

  });

  await step('detailed', async () => {
  // 6. Detailed report needs Premium
  await page.getByRole('button', { name: /^דו"ח מפורט/ }).click();
  check('detailed report opens the paywall', ((await page.locator('#paywall-title').textContent({ timeout: 8000 }).catch(() => '')) || '').includes('דו"ח מפורט'));
  await shot('7-detailed-paywall');
  });

  const failedResources = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter(e => e.responseStatus >= 400).map(e => `${e.responseStatus} ${e.name}`)).catch(() => []);
  if (failedResources.length) console.log("failed resources:", failedResources.join(' | '));
  // favicon: the web view asks for one the app doesn't need. "Share canceled": Capacitor's debug
  // bridge logs the share sheet being closed (the check closes it on purpose; the app ignores it).
  const ignorable = /favicon|ERR_FILE_NOT_FOUND.*\.map|Share canceled/;
  const realErrors = errors.filter(e => !ignorable.test(e));
  check('no console errors', realErrors.length === 0, [...new Set(realErrors)].join(' | '));
  if (realErrors.length) console.log('console errors:\n' + [...new Set(realErrors)].join('\n'));

  console.log(results.join('\n'));
  const failed = results.filter(r => r.startsWith('FAIL')).length;
  console.log(`${results.length - failed}/${results.length} passed`);
  await device.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { console.log(results.join('\n')); console.log('CRASH', e.stack || e); process.exit(1); });
