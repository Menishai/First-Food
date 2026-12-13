#!/usr/bin/env bash
# Installs the debug APK on the emulator, opens the app and walks the first screens.
# Fails if the app crashes or does not show its first screen. Screens go to ./launch-check/.
set -u
APK="$1"
OUT=launch-check
mkdir -p "$OUT"
UI=".github/scripts/android_ui.py"

dump() { # $1 = step name. Retries: the web view's text can take a moment to appear.
  for attempt in 1 2 3 4 5 6; do
    rm -f "$OUT/$1.xml"
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb pull /sdcard/ui.xml "$OUT/$1.xml" >/dev/null 2>&1
    if [ -s "$OUT/$1.xml" ] && [ -n "$(python3 "$UI" texts "$OUT/$1.xml" 2>/dev/null)" ]; then break; fi
    sleep 5
  done
  adb exec-out screencap -p > "$OUT/$1.png"
  echo "----- screen: $1 -----"
  python3 "$UI" texts "$OUT/$1.xml" || echo "(no screen text)"
}
tap() { # $1 = text, or class:Name
  local xy
  if [[ "$1" == class:* ]]; then xy=$(python3 "$UI" find-class "$OUT/$2.xml" "${1#class:}");
  else xy=$(python3 "$UI" find "$OUT/$2.xml" "$1"); fi
  if [ -z "$xy" ]; then echo "::warning::Could not find '$1' on screen $2"; return 1; fi
  adb shell input tap $xy
}

adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n com.teimali.app/.MainActivity
sleep 25
dump 1-first-launch

tap "קראתי והבנתי" 1-first-launch && sleep 1
tap "דלג בינתיים" 1-first-launch && sleep 4
dump 2-home

tap "מעבר להגדרות פרופיל" 2-home && sleep 3
dump 3-settings

tap "Premium" 3-settings && sleep 3
dump 4-paywall

PID=$(adb shell pidof com.teimali.app | tr -d '\r')
adb logcat -d > "$OUT/logcat.txt"
echo "----- web console errors -----"
grep -E "Capacitor/Console|chromium" "$OUT/logcat.txt" | grep -iE "error|uncaught|refused|violat" | head -40 || true
echo "----- crashes -----"
grep -E "FATAL EXCEPTION" -A20 "$OUT/logcat.txt" | head -60 || true

FAIL=0
[ -n "$PID" ] || { echo "::error::The app is not running at the end of the check"; FAIL=1; }
grep -q "FATAL EXCEPTION" "$OUT/logcat.txt" && { echo "::error::The app crashed"; FAIL=1; }
python3 "$UI" find "$OUT/1-first-launch.xml" "טעימלי" >/dev/null || { echo "::error::The first screen did not show the app"; FAIL=1; }
python3 "$UI" find "$OUT/4-paywall.xml" "Premium" >/dev/null || { echo "::error::The paywall did not open"; FAIL=1; }
exit $FAIL
