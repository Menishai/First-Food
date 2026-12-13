#!/usr/bin/env bash
# Installs the debug APK on the emulator and drives the app through its web view.
# Fails if the app crashes or a check fails. Screens and the log go to ./launch-check/.
set -u
APK="$1"
mkdir -p launch-check
adb install -r "$APK" || exit 1
adb logcat -c
node .github/scripts/android-webview-check.cjs
STATUS=$?
adb logcat -d > launch-check/logcat.txt
echo "----- app log (Capacitor, notifications, errors) -----"
grep -E "Capacitor|LocalNotification|SecurityException|AndroidRuntime|teimali" launch-check/logcat.txt | grep -vE "Capacitor/Console.*\[log\]" | tail -60
if grep -q "FATAL EXCEPTION" launch-check/logcat.txt; then
  echo "::error::The app crashed"
  grep -E "FATAL EXCEPTION" -A20 launch-check/logcat.txt | head -60
  STATUS=1
fi
exit $STATUS
