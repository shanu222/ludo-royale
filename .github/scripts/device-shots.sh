#!/usr/bin/env bash
# Runs on the Android emulator in CI: installs the test-ads build, taps through the app and saves screenshots.
set -u
APK="$1"; OUT="$2"; PKG=com.resiliencetechlabs.ludoroyale
mkdir -p "$OUT"
shot() { adb exec-out screencap -p > "$OUT/$1.png"; echo "shot $1"; }
tap_text() { # tap the first on-screen element whose text or content-desc matches
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml /tmp/ui.xml >/dev/null 2>&1
  local b; b=$(python3 - "$1" <<'PY'
import re,sys
t=open('/tmp/ui.xml',encoding='utf-8',errors='ignore').read(); want=sys.argv[1]
for m in re.finditer(r'<node [^>]*>', t):
    n=m.group(0); tx=re.search(r' text="([^"]*)"',n); cd=re.search(r'content-desc="([^"]*)"',n); bd=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
    cl=re.search(r' class="([^"]*)"',n); hint=re.search(r' hint="([^"]*)"',n)
    hit=(tx and tx.group(1).strip()==want) or (cd and cd.group(1).strip()==want) or (hint and hint.group(1).strip()==want) or (want=='EDITTEXT' and cl and cl.group(1)=='android.widget.EditText')
    if bd and hit:
        x1,y1,x2,y2=map(int,bd.groups())
        if x2>x1 and y2>y1: print((x1+x2)//2,(y1+y2)//2); break
PY
); if [ -n "$b" ]; then adb shell input tap $b; echo "tap '$1' at $b"; else echo "not found: $1"; fi; }
adb install -r "$APK"
adb logcat -c
adb shell am start -n $PKG/.MainActivity
sleep 45; shot 00-first-run
adb shell input tap 495 1377; sleep 2; adb shell input text Shahnawaz; sleep 1; shot 00b-name
adb shell input keyevent 111; sleep 1; adb shell input tap 540 1989; sleep 8; shot 01-hall
tap_text "Shop"; sleep 6; shot 02-shop
tap_text "Profile"; sleep 5; shot 03-profile
tap_text "Challenges"; sleep 5; shot 04-challenges
tap_text "Online"; sleep 10; shot 04-online
adb shell input keyevent 4; sleep 3; shot 05-back-to-hall
adb shell input keyevent 4; sleep 2; shot 05b-press-back-again-toast
sleep 8; shot 05c-hall-later
tap_text "QUICK PLAY"; tap_text "Quick Play"; sleep 25; shot 06-game
adb shell input swipe 540 1500 540 700 150; sleep 8; shot 06b-game-rolled
adb shell input keyevent 4; sleep 3; shot 07-pause
adb logcat -d > "$OUT/logcat.txt"
grep -E "\[native\]|\[gfx\]|Capacitor/Console|AdMob|Ads|chromium" "$OUT/logcat.txt" | grep -v "^$" | tail -300 > "$OUT/app-log.txt" || true
ls -la "$OUT"
