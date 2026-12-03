"""Two real browsers play online: accounts, friend request, room invite, shared game, reconnect, quick match.
Needs: the server running (npm start) and an online build served at URL (API_URL set at build time)."""
import os, sys, time
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:4401/')
SHOTS = os.environ.get('SHOTS', '/tmp/lr-online-shots'); os.makedirs(SHOTS, exist_ok=True)
passed = 0; failed = []
def check(c, m):
    global passed
    if c: passed += 1
    else: failed.append(m); print('FAIL', m)

def seed(name, av):
    return "if(!sessionStorage.getItem('s')){sessionStorage.setItem('s',1);localStorage.setItem('ludoroyale.v1', JSON.stringify({v:1,profile:{name:'%s',avatar:'%s'},settings:{music:false,sfx:false,quality:'low',speed:'fast'}}))}" % (name, av)

def wait_for(pg, js, t=20000):
    try: pg.wait_for_function(js, timeout=t); return True
    except Exception: return False

def act(pg):
    """If it is my turn, play it like a person would (roll, or tap the first movable token)."""
    t = pg.evaluate("LR.G && LR.G.online && !LR.G.s.over && LR.G.wait && LR.G.wait.type")
    if t == 'roll': pg.click('#g-roll', force=True); return 'roll'
    if t == 'move': pg.evaluate("(()=>{const m=LR.E.legalMoves(LR.G.s); LR.G.wait.resolve({ti:m[0].ti})})()"); return 'move'
    return None

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    errors = []
    def page(name, av, w=420, h=860):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True)
        pg = c.new_page(); pg.add_init_script(seed(name, av))
        pg.on('pageerror', lambda e: errors.append(name + ': ' + str(e)))
        pg.goto(URL + '?autostart'); pg.wait_for_function('window.LR && LR.stage', timeout=30000)
        return c, pg
    ca, A = page('Ali', '🦊'); cb, B = page('Sara', '🐼', 390, 844)

    # accounts are created when Play Online opens
    A.click('#btn-online'); B.click('#btn-online')
    check(wait_for(A, "LR.ON.connected && LR.ON.user && LR.ON.user.code"), 'A online with a friend code')
    check(wait_for(B, "LR.ON.connected && LR.ON.user && LR.ON.user.code"), 'B online with a friend code')
    check(A.evaluate("LR.ON.user.name") == 'Ali', 'online name taken from profile')
    A.screenshot(path=f'{SHOTS}/1-play-tab.png')
    bcode = B.evaluate("LR.ON.user.code")

    # friend request A -> B, accept on B
    A.click('.modal [data-a="tab:friends"]'); A.fill('#on-fcode', bcode); A.click('.modal [data-a="addfriend"]')
    check(wait_for(A, "LR.ON.friends.outgoing.length===1"), 'request shows as sent')
    check(wait_for(B, "LR.ON.friends.incoming.length===1"), 'B receives the friend request live')
    B.click('.modal [data-a="tab:friends"]'); B.wait_for_timeout(300)
    B.screenshot(path=f'{SHOTS}/2-friend-request.png')
    B.click('.modal [data-a^="acc:"]')
    check(wait_for(A, "LR.ON.friends.friends.length===1 && LR.ON.friends.friends[0].status==='online'"), 'A sees B as an online friend')
    check(wait_for(B, "LR.ON.friends.friends.length===1"), 'B sees A as a friend')

    # A invites B from the friends list (creates a room automatically)
    A.click('.modal [data-a^="inv:"]')
    check(wait_for(A, "LR.ON.room && LR.ON.room.status==='lobby'"), 'room created for the invite')
    check(wait_for(B, "[...document.querySelectorAll('.modal h2')].some(h=>h.textContent.includes('invited you'))"), 'B gets an invite popup')
    B.screenshot(path=f'{SHOTS}/3-invite.png')
    B.click('.modal [data-a="join"]')
    check(wait_for(A, "LR.ON.room && LR.ON.room.seats.filter(s=>s.userId).length===2"), 'B joined the room')
    A.click('.modal [data-a="tab:play"]'); A.wait_for_timeout(300)
    A.screenshot(path=f'{SHOTS}/4-room-lobby.png')
    code = A.evaluate("LR.ON.room.code")
    check(len(code) == 6 and A.is_visible('.codebig'), 'room code shown')
    A.click('.modal [data-a="start"]')
    check(wait_for(A, "LR.G && LR.G.online && LR.G.s.players.length===4", 20000), 'A at the online table')
    check(wait_for(B, "LR.G && LR.G.online && LR.G.s.players.length===4", 20000), 'B at the online table')
    check(A.evaluate("LR.G.viewColor") != B.evaluate("LR.G.viewColor"), 'each player sits in their own seat')
    check(A.evaluate("LR.G.s.players.filter(p=>p.kind==='bot').length") == 2, 'open seats filled automatically')
    A.wait_for_timeout(1500)
    check(not A.evaluate("/\\bbots?\\b/i.test(document.querySelector('#game-ui').innerText)"), 'the word Bot never appears at the online table')
    # each sees themselves bottom-left
    check(A.get_attribute('.pp[data-slot="0"]', 'data-pi') == A.evaluate("String(LR.G.viewerId)"), 'A sits bottom-left')
    check(B.get_attribute('.pp[data-slot="0"]', 'data-pi') == B.evaluate("String(LR.G.viewerId)"), 'B sits bottom-left')

    # play turns in both browsers
    acts = 0; t0 = time.time()
    while time.time() - t0 < 70 and acts < 14:
        for pg in (A, B):
            if act(pg): acts += 1
        A.wait_for_timeout(250)
    check(acts >= 6, f'players took turns ({acts} actions)')
    A.screenshot(path=f'{SHOTS}/5-online-game-A.png'); B.screenshot(path=f'{SHOTS}/5-online-game-B.png')
    check(wait_for(A, "LR.G.pending===0", 15000) and wait_for(B, "LR.G.pending===0", 15000), 'animations caught up')
    A.wait_for_timeout(800)
    ma, mb = A.evaluate("LR.G.s.moves"), B.evaluate("LR.G.s.moves")
    check(abs(ma - mb) <= 1, f'both boards in sync (moves {ma} vs {mb})')
    # table chat: filtered message reaches the other player, bubble + badge
    A.click('#g-chat'); check(A.is_visible('#chat-panel'), 'chat panel opens')
    A.fill('#chat-input', 'Good luck Sara! my number 0300 1234567'); A.click('#chat-form button')
    check(wait_for(B, "[...document.querySelectorAll('#chat-list .chat-msg span:last-child')].some(e=>e.textContent==='Good luck Sara! my number ***')", 8000), 'chat message arrives, phone number hidden')
    check(wait_for(B, "!document.querySelector('#chat-badge').hidden", 5000), 'unread badge on the chat button')
    A.screenshot(path=f'{SHOTS}/10-chat.png'); A.click('#chat-x')
    # player card at the table -> friend request (A and B are already friends) / mute
    pid = B.evaluate("String(LR.G.s.players.findIndex((p,i)=>LR.G.seats.find(s=>s.pi===i&&s.userId===LR.ON.user.id)===undefined && LR.G.seats.find(s=>s.pi===i&&s.userId)))")
    B.click(f'.pp[data-pi="{pid}"]'); B.wait_for_timeout(300)
    check(B.is_visible('.pcard-modal') and 'Friends' in B.inner_text('.pcard-modal'), 'player card shows the friend status')
    B.screenshot(path=f'{SHOTS}/11-player-card.png')
    B.click('.modal [data-a="mute"]')
    A.fill('#chat-input', 'can you see this?') if A.is_visible('#chat-input') else None
    A.click('#g-chat'); A.fill('#chat-input', 'can you see this?'); A.click('#chat-form button'); A.click('#chat-x')
    B.wait_for_timeout(1500)
    check(not B.evaluate("[...document.querySelectorAll('#chat-list span:last-child')].some(e=>e.textContent==='can you see this?')"), 'muted player messages are hidden')
    # reactions
    B.click(f'.pp[data-pi="{pid}"]'); B.wait_for_timeout(300); B.click('.modal [data-a="mute"]')  # unmute
    B.evaluate("window.__bub=[]; new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>{ if(n.classList&&n.classList.contains('bubble')) window.__bub.push(n.textContent)}))).observe(document.querySelector('#game-ui'),{subtree:true,childList:true})")
    A.click('#g-chat'); A.click('#chat-quick button:nth-child(2)'); A.click('#chat-x')
    check(wait_for(B, "window.__bub.includes('😂')", 8000), 'reaction appears for the other player')

    # B reloads mid-game -> comes back to the same table
    B.reload(); B.wait_for_function('window.LR && LR.stage', timeout=30000)
    check(wait_for(B, "LR.G && LR.G.online && LR.G.s.players.length===4", 20000), 'reload reconnects to the same game')
    check(wait_for(A, "LR.G.seats.every(s=>s.bot||s.online)", 15000), 'A sees B back online')
    for _ in range(6):
        for pg in (A, B): act(pg)
        A.wait_for_timeout(300)
    # B leaves: a bot takes the seat, game continues for A
    B.evaluate("LR.leaveTable(false)")
    check(wait_for(A, "LR.G.seats.some(s=>s.left)", 10000), 'A sees B left (bot plays the seat)')
    A.evaluate("LR.leaveTable(false)")

    # a third player: sees others in the Players tab, sends a game request to a stranger, it auto-starts on accept
    cc, Cp = page('Zoya', '🦄', 400, 850)
    Cp.click('#btn-online'); check(wait_for(Cp, "LR.ON.connected"), 'C online')
    Cp.click('.modal [data-a="tab:players"]')
    check(wait_for(Cp, "(LR.ON.players||[]).some(p=>p.name==='Sara')", 12000), 'Players tab lists other online players')
    Cp.screenshot(path=f'{SHOTS}/8-players-tab.png')
    sid = Cp.evaluate("LR.ON.players.find(p=>p.name==='Sara').id")
    Cp.click(f'.modal [data-a="connect:{sid}"]')
    check(wait_for(B, "LR.ON.friends.incoming.some(x=>x.name==='Zoya')", 8000), 'friend request to a stranger arrives')
    Cp.click(f'.modal [data-a="challenge:{sid}"]')
    check(wait_for(B, "[...document.querySelectorAll('.modal h2')].some(h=>h.textContent.includes('wants to play'))", 8000), 'stranger game request popup')
    B.screenshot(path=f'{SHOTS}/9-game-request.png')
    B.click('.modal [data-a="join"]')
    check(wait_for(Cp, "LR.G && LR.G.online && LR.G.s.players.length===2", 15000) and wait_for(B, "LR.G && LR.G.online && LR.G.s.players.length===2", 15000), 'accepted request starts a 1v1 game for both')
    # friend request from the table to a non-friend
    zp = B.evaluate("String(LR.G.s.players.find(p=>p.name==='Zoya').id)")
    B.click(f'.pp[data-pi="{zp}"]'); B.wait_for_timeout(300)
    if B.is_visible('.modal [data-a^="acc:"]'): B.click('.modal [data-a^="acc:"]')
    else: B.click('.modal [data-a^="friend:"]')
    check(wait_for(Cp, "LR.ON.friends.friends.some(x=>x.name==='Sara') || LR.ON.friends.incoming.some(x=>x.name==='Sara')", 8000), 'friend request / accept from the table works')
    Cp.evaluate("LR.leaveTable(false)"); B.evaluate("LR.leaveTable(false)")
    # block: Sara blocks Zoya -> Zoya no longer sees her
    B.click('#btn-online'); B.wait_for_timeout(400); B.click('.modal [data-a="tab:players"]')
    wait_for(B, "(LR.ON.players||[]).some(p=>p.name==='Zoya')", 10000)
    zid = B.evaluate("LR.ON.players.find(p=>p.name==='Zoya').id")
    B.click(f'.modal [data-a^="block:{zid}"]'); B.click('.modal [data-a="yes"]')
    Cp.click('#btn-online'); Cp.wait_for_timeout(300); Cp.click('.modal [data-a="tab:play"]'); Cp.click('.modal [data-a="tab:players"]')
    Cp.wait_for_timeout(1500)
    check(not Cp.evaluate("(LR.ON.players||[]).some(p=>p.name==='Sara')"), 'blocked player disappears from the list')
    cc.close()

    # quick match: only A searching -> bots fill after BOT_FILL_SECONDS
    A.click('#btn-online'); A.wait_for_timeout(500)
    A.click('.modal [data-a="tab:play"]'); A.click('.modal [data-a="qsize:2"]'); A.click('.modal [data-a="quick"]')
    check(wait_for(A, "!!LR.ON.queue", 5000), 'searching screen')
    A.screenshot(path=f'{SHOTS}/6-searching.png')
    check(wait_for(A, "LR.G && LR.G.online && LR.G.s.players.length===2", 15000), 'quick match starts when no one else is searching')
    A.wait_for_timeout(1500)
    check(not A.evaluate("/\\bbots?\\b/i.test(document.querySelector('#game-ui').innerText)"), 'no Bot label in quick match')
    A.screenshot(path=f'{SHOTS}/7-quick-match.png')

    check(not errors, 'no page errors: ' + '; '.join(errors[:3]))
    b.close()
print(f'{passed}/{passed + len(failed)} online checks passed')
sys.exit(1 if failed else 0)
