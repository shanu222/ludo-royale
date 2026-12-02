"""End-to-end test of Ludo Royale in real Chrome (WebGL via SwiftShader).
Run: node build.mjs && node tests/serve.mjs dist 4400 &  then  python3 tests/e2e.py
"""
import os, sys, json
from playwright.sync_api import sync_playwright

URL = os.environ.get('URL', 'http://localhost:4400/')
SHOTS = os.environ.get('SHOTS', '/tmp/lr-e2e')
os.makedirs(SHOTS, exist_ok=True)
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
passed = 0; failed = []
def check(cond, name):
    global passed
    if cond: passed += 1
    else: failed.append(name); print('FAIL', name)

SEED = "if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded',1);localStorage.setItem('ludoroyale.v1', JSON.stringify({v:1,profile:{name:'Tester',avatar:'🦁'},settings:{music:false,sfx:false,speed:'fast'}}))}"

def wait_for(pg, js, timeout=20000):
    try: pg.wait_for_function(js, timeout=timeout); return True
    except Exception: return False

def step_game(pg, n=1):
    """Answer whatever the game waits for, n times."""
    for _ in range(n):
        wait_for(pg, "LR.G && (LR.G.s.over || (LR.G.wait && LR.G.wait.type))", 30000)
        t = pg.evaluate("LR.G && !LR.G.s.over && LR.G.wait && LR.G.wait.type")
        if t == 'roll': pg.evaluate("LR.G.wait.resolve({power:1})")
        elif t == 'move': pg.evaluate("(()=>{const m=LR.E.legalMoves(LR.G.s); LR.G.wait.resolve({ti:m[0].ti})})()")
        elif t == 'noMove': pg.evaluate("LR.G.wait.resolve('skip')")
        else: return
        pg.wait_for_timeout(150)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    errors = []
    ctx = b.new_context(viewport={'width': 1280, 'height': 760})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and 'AudioContext' not in m.text and 'GL Driver' not in m.text and errors.append(m.text))
    pg.add_init_script(SEED)
    pg.goto(URL)
    # splash
    check(wait_for(pg, "!document.querySelector('#sp-go').hidden", 30000), 'splash ready button')
    pg.click('#sp-go'); pg.wait_for_timeout(900)
    check(pg.is_visible('#hall-ui'), 'hall visible')
    check(pg.eval_on_selector_all('.tlabel', 'e=>e.length') == 5, 'five table labels')
    check(pg.inner_text('#me-name') == 'Tester', 'profile name shown')
    check(pg.inner_text('#coins') == '200', 'starting coins')
    # setup sheet
    pg.click('.tlabel[data-id="team"]', force=True); pg.wait_for_timeout(500)
    check(pg.is_visible('#sheet'), 'setup sheet opens')
    check('Team 2v2' in pg.inner_text('#sh-title'), 'team title')
    check(pg.query_selector('.seg[data-k="players"]') is None, 'team has fixed players')
    pg.click('#sheet-x'); pg.wait_for_timeout(400)
    check(not pg.is_visible('#sheet'), 'sheet closes')
    jsclick = lambda sel: pg.evaluate("s=>document.querySelector(s).click()", sel)
    pg.wait_for_timeout(1200); jsclick('.tlabel[data-id="classic"]'); pg.wait_for_timeout(400)
    jsclick('.seg[data-k="players"] button[data-v="2"]'); jsclick('.colors button[data-c="blue"]'); jsclick('.seg[data-k="level"] button[data-v="hard"]')
    check(pg.is_visible('.colors button.c-blue.on'), 'colour selected')
    jsclick('.sw[data-t="power"]'); check(pg.is_visible('.sw[data-t="power"].on'), 'power toggle on')
    jsclick('.sw[data-t="power"]')
    pg.screenshot(path=f'{SHOTS}/setup.png')
    jsclick('#sh-go'); pg.wait_for_timeout(1500)
    check(pg.evaluate("!!LR.G && LR.G.s.players.length===2"), '2-player game started')
    check(pg.evaluate("LR.G.s.players.find(p=>p.kind==='human').color") == 'blue', 'human is blue')
    check(pg.evaluate("LR.G.s.players.find(p=>p.kind==='bot').color") == 'green', 'bot sits opposite')
    check(pg.evaluate("LR.G.s.players.find(p=>p.kind==='bot').level") == 'hard', 'bot level hard')
    check(pg.eval_on_selector_all('.pp[data-pi]', 'e=>e.length') == 2, 'two player panels')
    check(pg.is_visible('.pp[data-slot="0"]') and pg.get_attribute('.pp[data-slot="0"]', 'data-pi') == pg.evaluate("String(LR.G.viewerId)"), 'you sit bottom-left')
    # real roll click
    first_is_me = pg.evaluate("LR.E.current(LR.G.s).kind==='human'")
    if not first_is_me: step_game(pg, 3)
    check(wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll'", 40000), 'waiting for human roll')
    rolls = pg.evaluate("LR.G.s.players[LR.G.viewerId].stats.rolls")
    pg.click('#g-roll', force=True)
    check(wait_for(pg, f"LR.G.s.players[LR.G.viewerId].stats.rolls>{rolls}", 20000), 'roll button throws the dice')
    check(wait_for(pg, "document.querySelector('.pp[data-slot=\"0\"] .pdie').textContent.length===1", 8000), 'dice value shown on panel')
    # make a real token tap on the canvas
    check(wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll' && LR.E.current(LR.G.s).kind==='human'", 60000), 'back to my roll')
    pg.evaluate("""(()=>{const s=LR.G.s; const me=s.players[LR.G.viewerId]; me.tokens=[10,20,-1,-1]; LR.stage.layoutTokens(s,true);})()""")
    pg.evaluate("LR.force(3); LR.G.wait.resolve({power:1})")
    check(wait_for(pg, "LR.G.wait && LR.G.wait.type==='move'", 20000), 'two tokens -> asks me to pick')
    pos = pg.evaluate("""(()=>{const tk=LR.stage.tokens[LR.G.viewerId+':1']; const v=tk.g.getWorldPosition(new tk.g.position.constructor()); v.y+=0.02; return LR.stage.screenOf(v);})()""")
    pg.mouse.click(pos['x'], pos['y'])
    check(wait_for(pg, "LR.G.s.players[LR.G.viewerId].tokens[1]===23", 15000), 'tapping a 3D token moves it')
    pg.screenshot(path=f'{SHOTS}/game-desktop.png')
    # pause via browser back (Android back button)
    wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll'", 40000)
    pg.go_back(); pg.wait_for_timeout(500)
    check(pg.is_visible('.modal') and 'paused' in pg.inner_text('.modal').lower(), 'back button opens pause')
    pg.go_back(); pg.wait_for_timeout(400)
    check(not pg.is_visible('.modal') and pg.evaluate('!!(window.LR && LR.G)'), 'back again resumes (still in game)')
    # leave + resume
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.click('.modal [data-a="leave"]'); pg.wait_for_timeout(800)
    check(pg.is_visible('#hall-ui') and pg.is_visible('#btn-resume'), 'leave table shows resume')
    saved_moves = pg.evaluate("LR.save.game.s.moves")
    pg.reload(); check(wait_for(pg, "!document.querySelector('#sp-go').hidden", 30000), 'reload ok')
    pg.click('#sp-go'); pg.wait_for_timeout(600)
    check(pg.is_visible('#btn-resume'), 'resume survives reload')
    pg.click('#btn-resume'); pg.wait_for_timeout(1200)
    check(pg.evaluate("LR.G && LR.G.s.moves") == saved_moves, 'resumed exact game')
    # power cards: freeze
    pg.evaluate("LR.leaveTable(false)"); pg.wait_for_timeout(500)
    pg.evaluate("LR.startTable({tableId:'power',mode:'classic',power:true,pass:false,players:4,level:'easy',color:'red',fair:true,threeSixes:true})")
    pg.wait_for_timeout(1000)
    check(pg.evaluate("LR.G.s.orbs.length")==4 and len(pg.evaluate("Object.keys(LR.stage.orbMeshes)"))==4, 'power gems on board')
    pg.evaluate("""(()=>{const s=LR.G.s; s.turn=LR.G.viewerId; s.phase='roll'; s.players[LR.G.viewerId].card='freeze'; if(LR.G.wait) LR.G.wait.resolve('refresh');})()""")
    check(wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll' && LR.E.current(LR.G.s).kind==='human'", 30000), 'my turn with card')
    pg.wait_for_timeout(300)
    check(pg.is_visible('#g-card'), 'card button visible')
    pg.click('#g-card'); pg.wait_for_timeout(400)
    check(pg.is_visible('.cardtgt button'), 'freeze target list')
    pg.click('.cardtgt button'); pg.wait_for_timeout(800)
    check(pg.evaluate("LR.G.s.players.some(p=>p.frozen===1) && !LR.G.s.players[LR.G.viewerId].card"), 'freeze applied and card used')
    check(not pg.is_visible('.mback'), 'freeze picker closes')
    # shield via pick
    wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll' && LR.E.current(LR.G.s).kind==='human'", 60000)
    pg.evaluate("""(()=>{const s=LR.G.s; const me=s.players[LR.G.viewerId]; me.tokens=[5,-1,-1,-1]; me.card='shield'; LR.stage.layoutTokens(s,true); LR.G.wait.resolve('refresh');})()""")
    wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll'", 20000); pg.wait_for_timeout(300)
    pg.click('#g-card'); pg.wait_for_timeout(300)
    check(pg.evaluate("!!LR.G.picking"), 'shield asks to pick a token')
    pg.evaluate("LR.G.picking({pi:LR.G.viewerId, ti:0})"); pg.wait_for_timeout(700)
    check(pg.evaluate("LR.E.isShielded(LR.G.s, LR.G.viewerId, 0)"), 'shield applied')
    pg.screenshot(path=f'{SHOTS}/power.png')
    # finish a game -> results, coins, stats
    coins0 = pg.evaluate("LR.save.coins")
    pg.evaluate("""(()=>{const s=LR.G.s; const me=s.players[LR.G.viewerId]; me.tokens=[56,56,56,54]; me.card=null; s.turn=LR.G.viewerId; s.phase='roll'; LR.stage.layoutTokens(s,true); if(LR.G.wait) LR.G.wait.resolve('refresh');})()""")
    wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll'", 20000)
    pg.evaluate("LR.force(2); LR.G.wait.resolve({power:1})")
    wait_for(pg, "LR.G.s.over || (LR.G.wait && LR.G.wait.type==='move')", 15000)
    if pg.evaluate("!LR.G.s.over && LR.G.wait && LR.G.wait.type==='move'"): pg.evaluate("LR.G.wait.resolve({ti:3})")
    pg.wait_for_timeout(200)
    if not pg.evaluate("LR.G.s.over"):
        step_game(pg, 2)
    check(wait_for(pg, "!!document.querySelector('.podium')", 30000), 'results screen')
    pg.wait_for_timeout(1500)
    check(pg.evaluate("LR.save.coins") > coins0, 'coins awarded')
    check(pg.evaluate("LR.save.stats.wins") >= 1 and pg.evaluate("LR.save.game") is None, 'win recorded, save cleared')
    pg.screenshot(path=f'{SHOTS}/results.png')
    pg.click('.modal [data-a="hall"]'); pg.wait_for_timeout(700)
    check(pg.is_visible('#hall-ui') and not pg.is_visible('#btn-resume'), 'back to hall after result')
    # shop
    pg.evaluate("LR.save.coins=2000"); pg.click('#btn-shop'); pg.wait_for_timeout(300)
    pg.click('.modal [data-a="buy:gold"]'); pg.wait_for_timeout(300)
    check(pg.evaluate("LR.save.owned.dice.includes('gold') && LR.save.equip.dice==='gold' && LR.save.coins===1200"), 'buy + equip dice')
    pg.click('.modal [data-tab="felt"]'); pg.click('.modal [data-a="buy:royal"]'); pg.wait_for_timeout(200)
    check(pg.evaluate("LR.save.equip.felt==='royal'"), 'buy table felt')
    pg.screenshot(path=f'{SHOTS}/shop.png')
    pg.click('.modal .x'); pg.wait_for_timeout(200)
    # daily + settings + rules
    pg.click('#btn-daily'); pg.wait_for_timeout(300)
    check(pg.eval_on_selector_all('.ch', 'e=>e.length') == 3, 'three daily challenges')
    pg.click('.modal .x')
    pg.click('#btn-settings'); pg.wait_for_timeout(300)
    pg.click('.sw[data-t="vibrate"]'); check(pg.evaluate("LR.save.settings.vibrate===false"), 'settings toggle saves')
    pg.click('.modal [data-a="done"]')
    pg.click('#btn-rules'); pg.wait_for_timeout(300); check('power cards' in pg.inner_text('.modal').lower(), 'rules open'); pg.click('.modal [data-a="ok"]')
    # team mode + pass & play
    pg.evaluate("LR.startTable({tableId:'team',mode:'team',power:false,pass:false,players:4,level:'normal',color:'yellow',fair:true,threeSixes:true})"); pg.wait_for_timeout(900)
    check(pg.evaluate("(()=>{const s=LR.G.s; const me=s.players[LR.G.viewerId]; const mate=s.players.find(p=>p.team===me.team&&p.id!==me.id); return mate.color==='red' && mate.kind==='bot'})()"), 'team partner opposite')
    step_game(pg, 3)
    pg.evaluate("LR.leaveTable(false)"); pg.wait_for_timeout(400)
    pg.evaluate("LR.startTable({tableId:'pass',mode:'classic',power:false,pass:true,players:3,level:'normal',color:'red',fair:true,threeSixes:true,names:['Ali','Sara','']})"); pg.wait_for_timeout(900)
    check(pg.evaluate("LR.G.s.players.every(p=>p.kind==='human') && LR.G.s.players[1].name==='Sara' && LR.G.s.players[2].name==='Yellow'"), 'pass & play names')
    check(wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll'", 10000) and pg.inner_text('#g-roll-t') == 'RED', 'roll button shows whose turn')
    pg.evaluate("LR.leaveTable(false)"); pg.wait_for_timeout(400)
    # quick mode timer auto-plays
    pg.evaluate("LR.startTable({tableId:'quick',mode:'quick',power:false,pass:false,players:2,level:'easy',color:'red',fair:true,threeSixes:true})"); pg.wait_for_timeout(600)
    check(pg.evaluate("LR.G.s.players.every(p=>p.tokens.length===2 && p.tokens[0]===0)"), 'quick: 2 tokens, one out')
    wait_for(pg, "LR.G.wait && LR.G.wait.type==='roll' && LR.E.current(LR.G.s).kind==='human'", 40000)
    r0 = pg.evaluate("LR.G.s.players[LR.G.viewerId].stats.rolls")
    check(wait_for(pg, f"LR.G.s.players[LR.G.viewerId].stats.rolls>{r0}", 25000), 'quick: turn timer auto-rolls')
    pg.evaluate("LR.leaveTable(false)")
    check(not errors, 'no page errors: ' + '; '.join(errors[:3]))
    ctx.close()

    # responsive: no overflow, board fits between HUD bars
    for (w, h, tag) in [(390, 844, 'phone'), (360, 740, 'small'), (844, 390, 'phone-land'), (820, 1180, 'tablet'), (1920, 1080, 'fhd')]:
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 900, is_mobile=w < 900)
        q = c.new_page(); errs = []
        q.on('pageerror', lambda e: errs.append(str(e)))
        q.add_init_script(SEED); q.goto(URL + '?autostart')
        wait_for(q, "window.LR && LR.stage", 30000); q.wait_for_timeout(1500)
        q.screenshot(path=f'{SHOTS}/{tag}-hall.png')
        check(q.evaluate("document.scrollingElement.scrollWidth<=innerWidth"), f'{tag}: hall no overflow')
        q.evaluate("LR.startTable({tableId:'classic',mode:'classic',power:true,pass:false,players:4,level:'normal',color:'green',fair:true,threeSixes:true})")
        q.wait_for_timeout(2500)
        fit = q.evaluate("""(()=>{const st=LR.stage; const b=st.active.board; const V=b.position.constructor; const pts=[[-0.34,-0.34],[0.34,-0.34],[0.34,0.34],[-0.34,0.34]].map(([x,z])=>{const v=new V(x,0,z); b.localToWorld(v); return st.screenOf(v);});
          const xs=pts.map(p=>p.x), ys=pts.map(p=>p.y); const I=st.insets;
          return {w:Math.max(...xs)-Math.min(...xs), h:Math.max(...ys)-Math.min(...ys), ok: Math.min(...xs)>=I.left-4 && Math.max(...xs)<=innerWidth-I.right+4 && Math.min(...ys)>=I.top-4 && Math.max(...ys)<=innerHeight-I.bottom+4};})()""")
        check(fit['ok'], f'{tag}: board inside safe area {fit}')
        check(fit['w'] > min(w, h) * 0.55, f'{tag}: board is large ({int(fit["w"])}px)')
        check(q.evaluate("document.scrollingElement.scrollWidth<=innerWidth"), f'{tag}: game no overflow')
        q.screenshot(path=f'{SHOTS}/{tag}-game.png')
        check(not errs, f'{tag}: no errors {errs[:2]}')
        c.close()
    b.close()

print(f'{passed}/{passed + len(failed)} end-to-end checks passed')
sys.exit(1 if failed else 0)
