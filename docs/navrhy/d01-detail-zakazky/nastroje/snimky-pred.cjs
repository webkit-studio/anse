const { chromium, devices } = require('playwright');
const ids = Object.fromEntries(require('fs').readFileSync(process.argv[2],'utf8').trim().split('\n').filter(l=>l.includes('|')).map(l=>{const [id,ph,n]=l.split('|');return [n,id]}));
const OUT = process.argv[3];
const base = 'http://localhost:5173';
async function login(ctx, code){ const r = await ctx.request.post(base+'/api/login',{data:{code}}); if(!r.ok()) throw new Error('login '+r.status()); }
(async()=>{
  const b = await chromium.launch();
  // desktop kancelář (Marek)
  const d = await b.newContext({ viewport:{width:1440,height:900}, deviceScaleFactor:1 });
  await login(d,'999999');
  const p = await d.newPage();
  const list = [['k-zamereni','Ukázka Vesecká'],['k-naceneni','Ukázkový dům Lipová'],['k-montazi-bez-terminu','Ukázka Horáček'],['k-montazi-s-terminem','Ukázka Benešová'],['zruseno','Ukázka Dvořák']];
  for (const [slug,n] of list){
    await p.goto(base+'/zakazky/'+ids[n]); await p.waitForLoadState('networkidle'); await p.waitForTimeout(600);
    await p.screenshot({ path: `${OUT}/desktop-${slug}.png`, fullPage: true });
  }
  // mobil technik (Jakub)
  const m = await b.newContext({ ...devices['iPhone 13'], viewport:{width:390,height:844}, deviceScaleFactor:1 });
  await login(m,'111111');
  const mp = await m.newPage();
  for (const [slug,n] of list){
    await mp.goto(base+'/zakazky/'+ids[n]); await mp.waitForLoadState('networkidle'); await mp.waitForTimeout(600);
    await mp.addStyleTag({content:'.tech-footer{position:static!important;margin-top:16px} .tech-body-footer{padding-bottom:0!important}'}); await mp.screenshot({ path: `${OUT}/mobil-${slug}.png`, fullPage: true });
  }
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
