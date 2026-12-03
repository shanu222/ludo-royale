# Ludo Royale

Classic Ludo in a 3D royal game hall. Walk into a grand hall with chandeliers, tap a table, sit down and play with physically thrown dice.

Built by Resilience Technologies Labs.

## Features

**The hall**
- A 3D grand hall:
  - **Architecture:** polished marble floor with brass inlays, wood-panelled walls with damask, pilasters and arched night windows with velvet curtains, and a coffered gold ceiling.
  - **Lighting:** crystal chandeliers, candle sconces and floor candelabras, with a soft glow effect on the candles.
  - **Decor:** a Persian rug under every table, a red carpet with brass rope barriers, marble urns with topiaries, paintings, and a royal crest over the grand arch.
- Guests sit and play at the other tables.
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
- **Controls:** tap ROLL, swipe up on the board, shake the phone (optional), or press Space. You choose every move yourself: on a 6, every token in base lights up so you pick which one comes out. Auto-move is off by default and can be turned on in Settings.
- **Two camera views:** seat view and top view. The board is always fitted between the HUD bars on any screen.

**Rules and options**
- The real rules: a 6 brings a token out, safe star and start squares, exact roll home, bonus roll for a 6, a capture or reaching home, and three 6s end the turn (optional).
- **Power cards:** 🛡️ Shield, 🚀 Boost, 🔄 Swap, ❄️ Freeze, 🎲 Reroll. Bots use them too.
- **Fair dice (optional):** after 3 turns stuck in base, a 6 becomes more likely.
- **Bot skill:** Easy, Normal or Hard. In 600 test games, Hard beat Easy 87% of the time and Normal 63%.

**Online play** (Railway server)
- **Accounts:** a guest account is created with one tap, with no email needed. Each player gets a friend code such as `LR-K7P2QX`.
- **Friends:** send friend requests by code, accept or decline them, and see who is online or in a game.
- **Invites:** invite a friend straight to your table; they get a popup with a Join button.
- **Players online:** see everyone online and send any of them a game request (a 1v1 starts as soon as they accept) or a friend request.
- **Safety:** players can block anyone, and a switch in Profile limits requests to friends only. Requests from strangers expire after a minute.
- **Private rooms:** 6-letter room codes for Classic, Quick, Power or Team 2v2, with a share link and host controls (add a bot, remove a seat, start).
- **Quick match:** 2 or 4 players. If no one else is free, computer players fill empty seats after 20 seconds. They play like people: varied thinking time, a mix of skill levels and the occasional reaction. The Quick match card says that computer players may fill seats.
- **Fair play:** the server rolls every die and checks every move, so players can't cheat by changing the page.
- **Turns and connections:**
  - Each turn has a 20-second timer, after which auto-play takes over.
  - If you lose your connection, a bot covers your turns until you reconnect, and reloading the app takes you back to the same table.
- **Table chat:** players at the same table can chat (up to 80 characters) or tap quick reactions. Messages also pop up over the sender's panel, and an unread badge shows on the chat button.
  - **Chat safety:** bad words are masked, and links, phone numbers, emails and @handles are blocked, so players can't move each other to other apps. Messages are rate-limited, and players can mute or block anyone. Table chat can be switched off in Settings.
- **Player cards:** tap any player's panel at the table to see their progress and to add them as a friend, accept their request, mute or block them.
- **Names:** player names are checked for offensive words.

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
src/scene.js      Three.js renderer, tables, board, tokens, dice, camera, glow effects
src/hall.js       hall architecture, rugs, curtains, decor, seated players
src/textures.js   procedural board, marble, wood, felt, dice textures
src/audio.js      generated sound effects + lounge music (Web Audio)
src/store.js      coins, skins, stats, daily challenges, saved game
src/main.js       app controller: hall, setup, turn loop, HUD, menus, online lobby
src/net.js        online account, REST calls, auto-reconnecting WebSocket
src/online-shared.js  avatars, reactions, name rules (used by browser and server)
server/           Railway game server: index.js (REST), hub.js (rooms, matchmaking, games), db.js, migrations/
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
npm run test:server # 64 backend checks: accounts, friends, rooms, full online games, reconnect (needs Postgres)
python3 tests/online.e2e.py  # 41 checks with three real browsers playing online
npm start          # run the game server locally (needs DATABASE_URL)
npm run test:e2e   # 77 browser checks (needs Python Playwright + Chrome)
python3 tests/responsive.py   # 110 layout checks on 11 screens, from a 320 px phone to a 2560 px monitor
```

See `docs/DEPLOYMENT.md` for Railway and Vercel and `docs/ANDROID.md` for the APK/AAB.
