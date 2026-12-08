const { chromium, devices } = require('playwright');
// Stránka návrhu sama: není širší než obrazovka (PC 1500, telefon 390 a 360 px).
// Použití: node nastroje/stranka.cjs <složka pro snímky>
const path = require('path');
const OUT = path.resolve(process.argv[2] || 'snimky-stranka');
const URL = 'file://' + path.resolve(__dirname, '..', 'nahled.html');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  for (const [n, opt] of [['pc', { viewport: { width: 1500, height: 950 }, deviceScaleFactor: 1 }], ['tel', { ...devices['iPhone 13'], deviceScaleFactor: 1 }], ['tel360', { ...devices['iPhone 13'], viewport: { width: 360, height: 760 }, deviceScaleFactor: 1 }]]) {
    const c = await b.newContext(opt); const p = await c.newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await p.goto(URL); await p.waitForFunction(() => window.D02 && document.fonts.status === 'loaded'); await p.waitForTimeout(500);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, popis: document.querySelector('#nv-popisek').textContent, ov: (() => { const r = document.querySelector('.ov').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })(), siroke: [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('#nv-scena') && !e.closest('.st-tab-obal') && !e.closest('.ov-volby'); }).slice(0, 5).map((e) => e.tagName + '.' + e.className) }));
    console.log(n, JSON.stringify(m), 'chyby:', errs.length ? errs.join('|') : 'žádné');
    await p.screenshot({ path: `${OUT}/${n}-1.png` });
    await p.screenshot({ path: `${OUT}/${n}-cela.png`, fullPage: true });
    if (n === 'tel') {
      await p.evaluate(() => window.D02.nastav({ kdo: 'kancelar-pc' })); await p.waitForTimeout(300);
      console.log('tel→PC', await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, popis: document.querySelector('#nv-popisek').textContent, zoom: !document.querySelector('#nv-zoom').hidden })));
      await p.locator('#nahled').screenshot({ path: `${OUT}/tel-pc-nahled.png` });
      await p.locator('#nv-zoom').click(); await p.waitForTimeout(200);
      console.log('tel→PC zoom', await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, popis: document.querySelector('#nv-popisek').textContent })));
      await p.locator('#nahled').screenshot({ path: `${OUT}/tel-pc-zoom.png` });
    }
    await c.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
