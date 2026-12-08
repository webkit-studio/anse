// Snímky dnešní appky („před") ze skutečného lokálního běhu. Smyšlená data:
// ../d01-detail-zakazky/nastroje/smyslena-data.sql (jen lokální DB), testovací kódy z e2e.
//   node snimky-pred.cjs <ids.txt: id|faze|jmeno na řádek> <výstupní složka>
const { chromium, devices } = require('playwright');
const fs = require('fs');
const ids = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => { const [id, , n] = l.split('|'); return [n, id]; }));
const OUT = process.argv[3];
const base = 'http://localhost:5173';
const login = async (ctx, code) => { const r = await ctx.request.post(base + '/api/login', { data: { code } }); if (!r.ok()) throw new Error('login ' + r.status()); };
const list = [['k-zamereni', 'Ukázka Vesecká'], ['k-naceneni', 'Ukázkový dům Lipová'], ['k-montazi-bez-terminu', 'Ukázka Horáček'], ['k-montazi-s-terminem', 'Ukázka Benešová'], ['zruseno', 'Ukázka Dvořák']];
(async () => {
  const b = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  const d = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await login(d, '999999');
  const p = await d.newPage();
  for (const [slug, n] of list) {
    await p.goto(base + '/zakazky/' + ids[n]); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/pc-${slug}.png`, fullPage: true });
  }
  const m = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await login(m, '111111');
  const mp = await m.newPage();
  for (const [slug, n] of list) {
    await mp.goto(base + '/zakazky/' + ids[n]); await mp.waitForLoadState('networkidle'); await mp.waitForTimeout(500);
    await mp.addStyleTag({ content: '.tech-footer{position:static!important;margin-top:16px}.tech-body-footer{padding-bottom:0!important}' });
    await mp.screenshot({ path: `${OUT}/telefon-${slug}.png`, fullPage: true });
    if (slug === 'k-zamereni') {
      const karta = mp.locator('section.card').filter({ has: mp.locator('h2', { hasText: /^Zakázka$/ }) }).first();
      await karta.screenshot({ path: `${OUT}/telefon-karta-zakazka-dnes.png` });
    }
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
