# Test report

| Suite | What it covers | Result |
|---|---|---|
| `tests/engine.test.mjs` | Board geometry, every rule (leaving base, captures, safe squares, exact home, three sixes, Quick, Team, fair dice) and all five power cards. Then **2,400 complete bot-vs-bot games** across Classic/Quick/Team, with power cards on and off, checking every game ends and token values stay valid. | all pass |
| `tests/dice.test.mjs` | 600 physics throws from every corner, at different strengths, with tokens in the way. The die always shows the number the game decided and always stays on the board. Average throw is 1.06 s; one simulation takes about 1 ms. | 600/600 |
| `tests/e2e.py` | Real Chrome with WebGL: splash, hall, table labels, setup sheet, buying and equipping skins, daily challenges, settings, rules, the real ROLL button, tapping a 3D token, Android back button (pause, resume, stays in game), leave and resume after a page reload, Freeze and Shield cards, finishing a game (results, coins, stats), Team partner seating, Pass & Play names, Quick-mode turn timer. Then 5 screen sizes (360×740, 390×844, 844×390, 820×1180, 1920×1080): no overflow, board inside the safe area and large. | 77/77 |

| `tests/responsive.py` | 11 screens: iPhone SE 320×568, 360×740, 390×844, Pixel 412×915, 430×932, SE landscape 568×320, 844×390, iPad 768×1024 and 1024×768, laptop 1366×768, 2560×1440. Checks the hall, setup sheet, table list, game HUD and pause menu: no overflow, no overlapping controls, board inside the safe area and large. | 110/110 |
| `tests/server.test.mjs` | The real server and PostgreSQL. Covers guest accounts, profile edits, rejection of offensive names, forged tokens, CORS and oversized requests, friend requests (send, notify, duplicate, self, accept, decline), private rooms and invites, a full 4-seat online game played to the end over WebSockets, rejected out-of-turn moves, both players seeing the same result, game history and stats saved, quick match pairing and bot fill, reactions, disconnecting and reconnecting mid-game, and Team rooms. Also covers the online players list, game requests to non-friends that auto-start on accept, friend requests by player, blocking (hides players and stops their requests), the requests opt-out, and normal names for computer players. Also covers filtered table chat, chat rate limits and chat history restored on reconnect. | 64/64 |
| `tests/online.e2e.py` | Two real browsers: accounts, friend request and accept with live updates, invite popup, room lobby, shared online table (each player bottom-left), turns in both browsers, boards in sync, reactions, reload and reconnect, leaving (bot takes over), quick match when no one else is searching, the Players tab, a stranger's game request popup, accepting it to start a 1v1, blocking, and a check that the word "Bot" never appears at the online table. Also covers table chat with a phone number hidden, the unread badge, player cards, muting, and a friend request or accept from the table. | 41/41 |

Bot strength (600 games each): Hard beats Easy 87%, Hard beats Normal 63%, Normal beats Easy 75%.

## Bugs found and fixed by the tests
- **Back button:** starting a game right after closing the setup sheet could desync browser history, so a later back press would leave the app mid-game.
- **Freeze card:** the target picker stayed open after choosing a player.
- **Player panels:** leftover panels from a previous table could break the next game's panels.
- **Dice on slow devices:** the dice animation slowed down when the frame rate dropped. It now stays in real time.
- **Portrait hall:** the hall camera sat behind a wall column on tall phones.
- **Quick-mode timer:** the safety watchdog could restart a turn in the middle of an automatic dice throw, losing that roll. It now only acts when a turn is really stuck.
