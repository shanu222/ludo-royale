# Building the Android app (APK and AAB)

The Android app wraps the same web build with **Capacitor**, so the game runs fully offline inside the app. `capacitor.config.json` is already in the repo:
- app id: `com.resiliencetechlabs.ludoroyale`
- name: `Ludo Royale`
- web folder: `dist`

## One-time setup
You need Node 18+, Android Studio (with an SDK) and JDK 17.

```bash
npm install
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/app
npm run build
npx cap add android
npx cap sync android
```

### Optional: stop the screen sleeping during long games
Inside `<activity …>` in `android/app/src/main/AndroidManifest.xml`, add:
```xml
android:keepScreenOn="true"
```
The `@capacitor/app` plugin installed above sends the Android back button to the web page's history, which the game already handles: back closes windows, pauses the game, and exits from the hall. No code changes are needed.

### Icons and splash screen
- Use `public/icons/play-store-1024.png` and `public/icons/maskable-512.png`.
- In Android Studio, go to **File → New → Image Asset**, choose *Launcher Icons*, and pick `maskable-512.png`.
- For the Play listing, upload a 512 × 512 icon: `public/icons/icon-512.png`.

## Every release
```bash
npm run build && npx cap sync android
npx cap open android
```

In Android Studio:
1. Bump `versionCode` (+1 each release) and `versionName` in `android/app/build.gradle`.
2. Build the app you need:
   - **APK for testing:** go to **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. The file is in `android/app/build/outputs/apk/debug/`.
   - **AAB for Google Play:** go to **Build → Generate Signed App Bundle / APK → Android App Bundle**. Create your upload keystore once, keep it safe, and reuse it for every update. The file is in `android/app/release/app-release.aab`.

## Play Store notes
- **Category:** Board.
- **Content rating:** answer "No" to gambling. The game has no real-money betting, no chips and no payments. Coins are earned only by playing.
- **Data safety:** the app collects no data. Progress is stored only on the device.
- **Target audience:** if you include children, set AdMob to child-directed ads when you add them later.

## Adding AdMob later (optional)
Add `@capacitor-community/admob` and show ads only at natural breaks:
- an interstitial after the results screen, at most every 2 games;
- a rewarded ad for "double coins" on the results screen.

Never show ads during a turn.
