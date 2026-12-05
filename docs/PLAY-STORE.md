# Ludo Royale: Google Play listing and Play Console answers

App: **Ludo Royale** · package `com.resiliencetechlabs.ludoroyale` · version 1.1.0 (versionCode 2)
Developer: Resilience Technologies Labs (SMC-Private) Limited (organisation account)

---

## 1. Main store listing

**App name** (30 max)
```
Ludo Royale: 3D Board Game
```

**Short description** (80 max)
```
Classic Ludo in a 3D royal hall. Play bots, friends or online with real dice.
```

**Full description** (4,000 max)
```
Step into a grand royal hall, take a seat at a table and play Ludo the way it was meant to be played, with dice you actually throw.

Ludo Royale is classic Ludo in a beautiful 3D hall with crystal chandeliers, marble floors and velvet curtains. Tap a table, sit down and play against smart bots, friends on the same phone, or players online.

FIVE WAYS TO PLAY
• Classic Ludo: 2 to 4 players, four tokens each, the real rules.
• Quick Ludo: two tokens each and 15-second turns for a fast game.
• Power Ludo: land on glowing gems to win power cards such as Shield, Boost, Swap, Freeze and Reroll.
• Team 2v2: partners sit opposite and help each other home.
• Pass & Play: 2 to 4 friends on one device.

REAL DICE, FAIR RESULTS
Every throw is a physics simulation, so the die bounces and rolls across the board. Results are fair, and in online games the server rolls every die and checks every move, so no one can cheat.

PLAY ONLINE WITH FRIENDS
• Quick match with players from around the world.
• Private rooms with a 6-letter code you can share.
• Add friends with a friend code, see who is online and invite them to your table.
• Table chat and quick reactions, with filtered messages.
• Mute, block or report any player. You can limit requests to friends only.

YOU CHOOSE EVERY MOVE
Pick which token leaves base on a 6, plan captures and race home. Turn on auto-move if you prefer.

MORE TO ENJOY
• Coins earned by playing, and a Royal Shop with dice, tokens and table colours.
• Three daily challenges and stats with win streaks.
• Bots at Easy, Normal and Hard skill.
• Seat view or top view, shake to roll, lounge music and sound effects.
• Your game saves after every move, so you can pick up where you left off.
• Offline modes work without the internet.

Free to play with ads. No real-money purchases: coins have no cash value and cannot be bought.

Made in Pakistan by Resilience Technologies Labs.
```

**Graphics** (in the `store` folder)
| Asset | File | Play requirement |
|---|---|---|
| App icon | `app-icon-512.png` | 512 × 512 PNG |
| Feature graphic | `feature-graphic-1024x500.png` | 1024 × 500 |
| Phone screenshots | `02-hall.png`, `04-game.png`, `03-setup.png`, `05-game2.png`, `01-splash.png` | 2 to 8, 1080 × 1920 |

Tip: add 7-inch and 10-inch tablet screenshots later to appear in tablet search.

**Category:** Games → Board
**Tags:** Board, Ludo, Dice, Multiplayer, Family, Casual (choose up to 5 offered)
**Contact email:** shahnawaz@sustainablesolution360.com
**Website:** https://sustainablesolution360.com
**Privacy policy URL:** https://ludo-royale-zeta.vercel.app/privacy.html

---

## 2. App content (Policy → App content)

**Privacy policy:** https://ludo-royale-zeta.vercel.app/privacy.html

**App access:** All functionality is available without special access. (Online play creates a guest account automatically; no login details are needed.)

**Ads:** **Yes, my app contains ads.** (Google AdMob: banner on the hall screen, interstitial between games, optional rewarded videos.) The store page will show "Contains ads".

**Content rating (IARC questionnaire):**
- Category: Game
- Violence, fear, sexuality, language, controlled substances: No
- Simulated gambling: **No** (dice are a board-game mechanic; there is no betting, no wagering of coins and no casino content)
- Users can interact or exchange content with other users: **Yes** (table chat, friend requests)
- Shares the user's current physical location with other users: No
- Allows users to purchase digital goods: No
- Ads: the questionnaire does not change the rating for standard AdMob ads
- Unrestricted internet access (web browser): No
- Expected result: Everyone / PEGI 3 / IARC 3+, with the "Users Interact" notice

**Target audience and content:**
- Target age groups: **13–15, 16–17, 18 and over** (do not select under 13, because the game has chat with strangers; selecting under-13 brings in the Families policy)
- "Could your store listing unintentionally appeal to children?" Answer honestly; if asked, explain that online play with chat is for ages 13+ (stated in the privacy policy and terms).

**News app:** No · **COVID-19 tracing:** No · **Government app:** No · **Financial features:** None · **Health:** No

**Data safety form:**
| Question | Answer |
|---|---|
| Does your app collect or share any required user data types? | Yes |
| Is all user data encrypted in transit? | Yes |
| Do you provide a way for users to request that their data is deleted? | Yes |
| Account creation | "My app allows users to create an account" → username/other (guest account, no password) |
| Delete account URL | https://ludo-royale-zeta.vercel.app/delete-account.html |

Data types to declare:

Your own game server (**Collected**, **not Shared**, **Optional**, only for online play):
| Category → type | Purposes |
|---|---|
| Personal info → **Name** (display name/nickname) | App functionality |
| Personal info → **User IDs** (account ID, friend code) | App functionality, Fraud prevention, security and compliance |
| Messages → **Other in-app messages** (table chat, kept in reports) | App functionality, Fraud prevention, security and compliance |
| App activity → **Other actions** (online game results, friends, blocks) | App functionality |

Google AdMob SDK (**Collected** and **Shared**, **Required**, i.e. users can't turn it off inside the app):
| Category → type | Collected for | Shared for |
|---|---|---|
| Device or other IDs → **Device or other IDs** (advertising ID) | Advertising or marketing, Analytics, Fraud prevention | Advertising or marketing |
| Location → **Approximate location** (from IP) | Advertising or marketing, Analytics, Fraud prevention | Advertising or marketing |
| App activity → **App interactions** (ad views and taps) | Advertising or marketing, Analytics | Advertising or marketing |
| App info and performance → **Diagnostics** and **Crash logs** | Analytics, Fraud prevention | Analytics |

(Google's guide for this form: https://developers.google.com/admob/android/privacy/play-data-disclosure)
Do not declare: precise location, contacts, photos, files, financial info, health.
Service providers (Vercel, Railway) processing data for you do not count as "sharing".

**Advertising ID declaration** (App content → Advertising ID): **Yes**, the app uses an advertising ID, for **Advertising or marketing** and **Analytics**. The manifest includes `com.google.android.gms.permission.AD_ID`.

**Permissions:** INTERNET, ACCESS_NETWORK_STATE, VIBRATE and AD_ID (no sensitive permissions to declare).

---

## 3. AdMob setup
- App ID `ca-app-pub-3753880887983252~4405560426` (in `AndroidManifest.xml`).
- Ad units: banner `…/8229219970`, interstitial `…/6500371180`, rewarded `…/7298622544` (in `src/native.js`).
- `app-ads.txt` is live at https://sustainablesolution360.com/app-ads.txt. The Play listing's **website must be sustainablesolution360.com** so AdMob can verify it.
- After the app is published, in AdMob → Apps → Ludo Royale → App settings → **App store details → Add**, link the Play listing. AdMob reviews the app, then ads serve fully.
- AdMob → Privacy & messaging: create a **European regulations (GDPR)** message for Ludo Royale and publish it. The app shows it automatically through the consent form.
- Never tap your own live ads. Test with the `ludo-royale-test-ads-debug.apk` build, which shows Google's sample ads.

## 4. Release

1. **App integrity → App signing:** use Play App Signing (default). Upload `ludo-royale-1.1.0.aab`; it is signed with your upload key:
   - SHA-1 `AD:15:E4:8A:A0:0D:68:9D:DA:1C:A5:25:3B:0A:20:97:41:74:5C:1A`
   - SHA-256 `EA:22:FE:E2:99:EA:50:D1:1B:92:BC:86:C4:68:98:D9:D8:60:CF:0E:D2:CC:44:02:B0:D6:80:08:12:DE:F7:C4`
2. Upload `mapping-1.1.0.txt` as the deobfuscation file for this release (App bundle explorer → Downloads), so crash reports are readable.
3. Start with **Testing → Internal testing**, install from Play on a real phone, check: online quick match, friend code, chat, report, delete account, back button, offline play.
4. Then **Production → Create new release**, same AAB, countries: all (or start with Pakistan), release notes:
   ```
   First release of Ludo Royale: classic Ludo in a 3D royal hall with real dice, bots, Pass & Play, Power Ludo, Team 2v2 and online play with friends. Watch optional videos for free coins.
   ```
5. Organisation developer accounts do not need the 12-tester closed test that new personal accounts need.

## 5. Moderation
Reports arrive in the `reports` table on Railway Postgres:
```sql
SELECT id, created_at, reason, reported_name, details, chat FROM reports WHERE status = 'open' ORDER BY created_at DESC;
UPDATE reports SET status = 'actioned' WHERE id = 123;
```
To remove an abusive player, delete their account row (`DELETE FROM users WHERE id = …`). Play expects reports to be reviewed, so check this regularly.
