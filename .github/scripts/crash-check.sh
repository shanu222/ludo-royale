#!/usr/bin/env bash
# Installs an APK on the emulator, launches it and reports whether it crashes (stack trace saved).
set -u
APK="$1"; OUT="$2"; NAME="$3"; PKG=com.resiliencetechlabs.ludoroyale
mkdir -p "$OUT"
adb uninstall $PKG >/dev/null 2>&1
adb install -r "$APK" || { echo "INSTALL FAILED" > "$OUT/$NAME-result.txt"; exit 0; }
adb logcat -c
adb shell am start -W -n $PKG/.MainActivity
for t in 10 20 30 45 60; do sleep 10; done
adb exec-out screencap -p > "$OUT/$NAME-screen.png"
adb logcat -d > "$OUT/$NAME-logcat.txt"
if grep -q "FATAL EXCEPTION" "$OUT/$NAME-logcat.txt" || [ -z "$(adb shell pidof $PKG)" ]; then R=CRASHED; else R=RUNNING; fi
grep -A 60 "FATAL EXCEPTION" "$OUT/$NAME-logcat.txt" > "$OUT/$NAME-crash.txt" || true
grep -E "AndroidRuntime|\[native\]|Capacitor" "$OUT/$NAME-logcat.txt" | tail -80 > "$OUT/$NAME-app.txt" || true
echo "$R" > "$OUT/$NAME-result.txt"; echo "$NAME: $R"
