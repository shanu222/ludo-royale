"""Responsive sweep: hall, setup sheet, game HUD and results at many screen sizes.
Checks: no page overflow, board inside the safe area and large, HUD pieces don't overlap, sheet/modals fit."""
import os, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get('URL', 'http://localhost:4400/'); OUT = os.environ.get('SHOTS', '/tmp/lr-resp'); os.makedirs(OUT, exist_ok=True)
SIZES = [(320, 568, 'iphone-se'), (360, 740, 'android-small'), (390, 844, 'iphone'), (412, 915, 'pixel'), (430, 932, 'pro-max'),
         (568, 320, 'se-land'), (844, 390, 'phone-land'), (768, 1024, 'ipad'), (1024, 768, 'ipad-land'), (1366, 768, 'laptop'), (2560, 1440, 'qhd')]
SEED = "if(!sessionStorage.getItem('s')){sessionStorage.setItem('s',1);localStorage.setItem('ludoroyale.v1', JSON.stringify({v:1,profile:{name:'Shahnawaz',avatar:'🦁'},settings:{music:false,sfx:false,quality:'medium'}}))}"
OVERLAP = """(()=>{const els=[...document.querySelectorAll(%s)].filter(e=>e.offsetParent&&e.getBoundingClientRect().width>0);
  const r=els.map(e=>[e, e.getBoundingClientRect()]); const bad=[];
  for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const a=r[i][1],b=r[j][1]; const ox=Math.min(a.right,b.right)-Math.max(a.left,b.left), oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
    if(ox>2&&oy>2) bad.push((r[i][0].id||r[i][0].className)+' x '+(r[j][0].id||r[j][0].className));}
  const off=r.filter(([e,b])=>b.left<-1||b.top<-1||b.right>innerWidth+1||b.bottom>innerHeight+1).map(([e])=>e.id||e.className);
  return {bad, off};})()"""
fails = []; n = 0
def check(c, m):
    global n; n += 1
    if not c: fails.append(m); print('FAIL', m)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for w, h, tag in SIZES:
        mob = w < 1024 or h < 500
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=mob, is_mobile=mob and w < 1000, device_scale_factor=1)
        q = c.new_page(); errs = []
        q.on('pageerror', lambda e: errs.append(str(e)))
        q.add_init_script(SEED); q.goto(URL + '?autostart'); q.wait_for_function("window.LR && LR.stage", timeout=30000); q.wait_for_timeout(1800)
        q.screenshot(path=f'{OUT}/{tag}-1hall.png')
        check(q.evaluate("document.scrollingElement.scrollWidth<=innerWidth && document.scrollingElement.scrollHeight<=innerHeight"), f'{tag}: hall fits')
        o = q.evaluate(OVERLAP % "'.hall-top .chip, .hall-top .coins, .hall-top .ibtn, .hall-bottom .btn'")
        check(not o['bad'] and not o['off'], f'{tag}: hall HUD clean {o}')
        # setup sheet
        q.evaluate("document.querySelector('#btn-tables').click()"); q.wait_for_timeout(400)
        check(q.evaluate("(()=>{const m=document.querySelector('.modal').getBoundingClientRect(); return m.top>=0 && m.bottom<=innerHeight+1 && m.right<=innerWidth+1})()"), f'{tag}: tables list fits')
        q.evaluate("document.querySelector('.modal [data-a=power]').click()"); q.wait_for_timeout(700)
        q.screenshot(path=f'{OUT}/{tag}-2sheet.png')
        check(q.evaluate("(()=>{const s=document.querySelector('.sheet-card'); const r=s.getBoundingClientRect(); return r.top>=0 && r.right<=innerWidth+1 && s.scrollWidth<=s.clientWidth+1})()"), f'{tag}: setup sheet fits')
        q.evaluate("document.querySelector('#sh-go').click()"); q.wait_for_timeout(2600)
        q.screenshot(path=f'{OUT}/{tag}-3game.png')
        fit = q.evaluate("""(()=>{const st=LR.stage; const b=st.active.board; const V=b.position.constructor; const pts=[[-0.34,-0.34],[0.34,-0.34],[0.34,0.34],[-0.34,0.34]].map(([x,z])=>{const v=new V(x,0,z); b.localToWorld(v); return st.screenOf(v);});
          const xs=pts.map(p=>p.x), ys=pts.map(p=>p.y); const I=st.insets;
          return {w:Math.round(Math.max(...xs)-Math.min(...xs)), ok: Math.min(...xs)>=I.left-4 && Math.max(...xs)<=innerWidth-I.right+4 && Math.min(...ys)>=I.top-4 && Math.max(...ys)<=innerHeight-I.bottom+4};})()""")
        check(fit['ok'], f'{tag}: board inside safe area {fit}')
        check(fit['w'] >= min(w, h) * 0.5, f'{tag}: board large enough {fit}')
        o = q.evaluate(OVERLAP % "'.g-top .ibtn, .g-mode, .pp[data-pi], #g-roll'")
        check(not o['bad'] and not o['off'], f'{tag}: game HUD clean {o}')
        check(q.evaluate("document.scrollingElement.scrollWidth<=innerWidth"), f'{tag}: game no overflow')
        # card button + results modal
        q.evaluate("(()=>{const s=LR.G.s; s.players[LR.G.viewerId].card='swap'; s.players.forEach(p=>p.card=p.card||'shield'); })()"); q.wait_for_timeout(300)
        q.evaluate("document.querySelector('#g-pause').click()"); q.wait_for_timeout(400)
        check(q.evaluate("(()=>{const m=document.querySelector('.modal').getBoundingClientRect(); return m.top>=-1 && m.bottom<=innerHeight+1})()"), f'{tag}: pause menu fits')
        q.screenshot(path=f'{OUT}/{tag}-4pause.png')
        check(not errs, f'{tag}: no errors {errs[:2]}')
        c.close()
    b.close()
print(f'{n - len(fails)}/{n} responsive checks passed')
sys.exit(1 if fails else 0)
