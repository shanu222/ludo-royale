# Android app (APK and AAB)

The Android app wraps the same web build with **Capacitor 9** (`android/` folder, committed).
- App id: `com.resiliencetechlabs.ludoroyale` · name: `Ludo Royale`
- minSdk 26 (Android 8.0) · targetSdk / compileSdk 37
- The web app runs under `https://ludo-royale-zeta.vercel.app` inside the app (`server.hostname` in
  `capacitor.config.json`), so the Railway server's existing `ALLOWED_ORIGINS` already covers it.
  Everything is bundled, so offline modes work with no internet.
- Permissions: `INTERNET`, `VIBRATE` only.

## How a release is built
1. Bump `versionCode` (+1) and `versionName` in `android/app/build.gradle`.
2. Push to `main`. The **Android build** GitHub Action (`.github/workflows/android.yml`) builds an
   unsigned AAB and APK and puts them on the `android-build` branch (and as a workflow artifact).
   You can also run it by hand from the Actions tab (**Run workflow**).
3. Sign them with the upload key (keep `ludo-royale-upload.jks` and its password safe and private,
   never commit them):

```bash
git fetch origin android-build && git worktree add /tmp/lr-build origin/android-build
cd /tmp/lr-build
# AAB for Google Play
cp ludo-royale-unsigned.aab ludo-royale.aab
jarsigner -keystore ludo-royale-upload.jks -sigalg SHA256withRSA -digestalg SHA-256 ludo-royale.aab upload
# APK for direct install / testing
java -jar apksigner.jar sign --ks ludo-royale-upload.jks --ks-key-alias upload --out ludo-royale.apk ludo-royale-unsigned.apk
```

Upload `ludo-royale.aab` to Play Console. Play App Signing re-signs it with Google's app key.
If the upload key is ever lost, request an upload key reset in Play Console (App integrity).

You can also open `android/` in Android Studio and use **Build → Generate Signed App Bundle / APK**
with the same keystore.

## Play policy features in the app
- Privacy policy, terms and account deletion pages: `public/privacy.html`, `terms.html`,
  `delete-account.html` (served by Vercel), linked from Settings and Play Online → Profile.
- In-app account deletion: Settings → Delete online account (`DELETE /api/me`).
- Report players: player card → Report, or 🚩 in the players list (`POST /api/reports`, stored in the
  `reports` table with recent table chat, kept 12 months). Review with:
  `SELECT * FROM reports WHERE status = 'open' ORDER BY created_at DESC;`

See `docs/PLAY-STORE.md` for the store listing, Data safety and content rating answers.
