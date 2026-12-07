// Výřez karty Zakázka z návrhu (telefon 390 px) pro srovnání s dnešní appkou.
//   PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium node nastroje/snimek-karty.cjs
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(__dirname, '..', 'nahled.html'));
  await p.waitForFunction(() => window.D02 && document.fonts.status === 'loaded');
  await p.evaluate(() => window.D02.nastav({ kdo: 'technik-tel', faze: 'k_zamereni', varianta: 'zamereno', sirka: 390, nejhorsi: false, cela: true }));
  await p.waitForTimeout(300);
  await p.locator('#nv-obsah [data-karta="zakazka"]').screenshot({ path: path.resolve(__dirname, '..', 'snimky', 'karta-zakazka-navrh.png') });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
