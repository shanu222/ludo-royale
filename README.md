# Ludo Royale

Classic Ludo in a 3D royal game hall. Walk into a grand hall with chandeliers, tap a table, sit down and play with physically thrown dice.

Built by Resilience Technologies Labs.

## Features

**The hall**
- A 3D hall with marble floors, chandeliers and five tables, with guests playing at the other tables.
- Tap a table (or use **All tables**) to sit down. The camera walks you to your seat.

**Tables**
| Table | What it is |
|---|---|
| Classic Ludo | 2–4 players, four tokens, the real rules |
| Quick Ludo | two tokens each, one already out, 15-second turns |
| Power Ludo | glowing gems on the board give power cards |
| Team 2v2 | partners sit opposite; once you finish, you roll for your partner |
| Pass & Play | 2–4 friends on one device, with their own names |

**At the table**
- **Real dice:** every throw is a physics simulation (cannon-es), so the die bounces off the board edges and the tokens. The number is decided fairly first, then the die is oriented so that face lands on top. This is tested 600 times per run.
- **Tokens:** they hop square by square, captured tokens fly back to base, and finished tokens gather in the centre.
- **Opponents:** bot players sit at the table as avatars. They lean in on their turn, throw, cheer and sulk.
- **Controls:** tap ROLL, swipe up on the board, shake the phone (optional), or press Space.
- **Two camera views:** seat view and top view. The board is always fitted between the HUD bars on any screen.

**Rules and options**
- The real rules: a 6 brings a token out, safe star and start squares, exact roll home, bonus roll for a 6, a capture or reaching home, and three 6s end the turn (optional).
- **Power cards:** 🛡️ Shield, 🚀 Boost, 🔄 Swap, ❄️ Freeze, 🎲 Reroll. Bots use them too.
- **Fair dice (optional):** after 3 turns stuck in base, a 6 becomes more likely.
- **Bot skill:** Easy, Normal or Hard. In 600 test games, Hard beat Easy 87% of the time and Normal 63%.

**Progress and settings**
- Coins earned by playing, a Royal Shop (dice, tokens, table felt), 3 daily challenges, and stats with win streaks. No real-money purchases.
- **Save and resume:** the game saves after every move and survives closing the app or a crash.
- **Settings:** sound effects, lounge music (generated live), vibration, auto-move, shake to roll, game speed, and graphics quality (Auto/High/Medium/Low).

**Reliability**
- Auto quality steps graphics down on slow phones.
- The Android back button works: it closes windows and pauses the game instead of exiting.
- A watchdog restarts a stalled turn, and the game recovers if the GPU context is lost.
- Works offline as a PWA.

## Project layout
```
src/engine.js     rules, power cards, bot AI (pure, no DOM)
src/dice.js       physics dice throw + fair face mapping
src/scene.js      Three.js hall, tables, board, tokens, avatars, camera
src/textures.js   procedural board, marble, wood, felt, dice textures
src/audio.js      generated sound effects + lounge music (Web Audio)
src/store.js      coins, skins, stats, daily challenges, saved game
src/main.js       app controller: hall, setup, turn loop, HUD, menus
src/index.html    page template          src/style.css   UI styles
build.mjs         bundles everything into one dist/index.html (+ PWA files)
tests/            engine, dice and end-to-end tests
```

## Commands
```bash
npm install
npm run build      # -> dist/ (deploy this) and standalone/ludo-royale.html
npm test           # rules engine (2,400 simulated full games) + dice physics
npm run serve      # http://localhost:4400
npm run test:e2e   # 77 browser checks (needs Python Playwright + Chrome)
```

See `docs/DEPLOYMENT.md` for Vercel and `docs/ANDROID.md` for the APK/AAB.
