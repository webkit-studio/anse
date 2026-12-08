// Proklikání hlavních toků v návrhu + snímky (režim okna, lepivá lišta).
// Použití: node nastroje/klikani.cjs <složka pro snímky>   (napřed: python3 nastroje/sestav.py --lokalne)
const { chromium } = require('playwright');
const path = require('path');
const OUT = path.resolve(process.argv[2] || 'snimky-klikani');
require('fs').mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.resolve(__dirname, '..', 'nahled.html');
const log = [];
const ok = (c, t) => { log.push((c ? 'OK   ' : 'FAIL ') + t); };
(async () => {
  const b = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: 1500, height: 1050 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL); await p.waitForFunction(() => window.D02 && document.fonts.status === 'loaded'); await p.waitForTimeout(300);
  const ram = p.locator('#nv-ram-obal'); const R = p.locator('#nv-obsah');
  const snap = async (n) => { await p.waitForTimeout(250); await ram.screenshot({ path: `${OUT}/${n}.png` }); };
  const set = (s) => p.evaluate((s) => window.D02.nastav(s), s);
  const txt = (sel) => R.locator(sel).first().innerText();

  // a) PC K nacenění: doplnit cenu → termín všem → objednat
  await set({ kdo: 'kancelar-pc', faze: 'k_naceneni', varianta: 'prazdne', sirka: 1440, nejhorsi: false, cela: false });
  await snap('a1-pc-okno');
  const bar = await R.locator('.nv-akce').boundingBox(); const fr = await ram.boundingBox();
  ok(Math.abs(bar.y + bar.height - (fr.y + fr.height)) < 2, 'PC: lišta drží u spodního okraje okna');
  await R.locator('.blocking-go', { hasText: 'Cena zakázky' }).click();
  ok(await R.locator('#nv-pole').evaluate((e) => e === document.activeElement), 'čip Cena zakázky otevře pole v řádku s kurzorem');
  await snap('a2-pc-editace-ceny');
  await p.keyboard.type('30806,5'); await p.keyboard.press('Enter');
  ok((await txt('[data-row="zakazka:cenaZak"] .value-row-value')).replace(/ /g, ' ') === '30 806,50 Kč', 'cena se uloží jako 30 806,50 Kč');
  ok((await txt('.nv-hlaska')).includes('Termín dodání') && !(await txt('.nv-hlaska')).includes('Cena'), 'v hlášce zůstal jen čip Termín dodání, řádek hlášky stojí');
  ok((await txt('.nv-akce .btn')) === 'Zadat termín dodání', 'tlačítko vede na další chybějící údaj');
  await R.locator('.nv-akce .btn').click();
  await snap('a3-pc-sheet-dodani');
  ok((await txt('.sheet-title')) === 'Termín dodání', 'otevře se výběr data');
  await R.locator('.calendar-day', { hasText: /^18$/ }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await txt('[data-row="zakazka:dodani"] .value-row-value')).replace(/ /g, ' ') === '18. 12. 2026', 'společný termín je v řádku Dodání');
  ok((await txt('.nv-hlaska')).trim() === 'Nic nechybí.', 'po doplnění posledního údaje řádek hlášky zůstane: Nic nechybí.');
  ok((await txt('.nv-akce .btn')) === 'Objednáno', 'tlačítko je Objednáno');
  ok(await R.locator('.nv-akce .btn').evaluate((e) => e.classList.contains('btn-primary')), 'Objednáno je zelené (čeká na kancelář)');
  await snap('a4-pc-nic-nechybi');
  await R.locator('.nv-akce .btn').click();
  ok((await p.locator('#nv-ovladani [data-o="faze"][aria-pressed="true"]').innerText()) === 'K montáži', 'po Objednáno je zakázka K montáži');
  ok(await R.locator('.nv-akce .btn').evaluate((e) => e.classList.contains('btn-secondary')), 'v K montáži je krok za technika bílý');
  await snap('a5-pc-k-montazi');

  // b) PC po položkách: čip vybere zbylé, lišta se přepne, termín jen vybraným
  await set({ kdo: 'kancelar-pc', faze: 'k_naceneni', varianta: 'rozpracovano', sirka: 1440, cela: false });
  await R.locator('.blocking-go').click();
  ok((await R.locator('tr.nv-vybrano').count()) === 2, 'čip „Dodání u 2 položek" zaškrtne právě ty dvě');
  ok((await txt('.nv-akce-text')).replace(/ /g, ' ') === 'Vybráno 2 z 8', 'lišta ukazuje Vybráno 2 z 8');
  await snap('b1-pc-vyber');
  await R.locator('.nv-akce .btn-primary').click();
  ok((await txt('.sheet-title')).replace(/ /g, ' ') === 'Termín dodání pro 2 položky', 'sheet říká, kolika položkám termín nastaví');
  await snap('b2-pc-sheet-vyber');
  await R.locator('.calendar-nav[aria-label="Další měsíc"]').click(); await R.locator('.calendar-day', { hasText: /^15$/ }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await txt('[data-row="zakazka:dodani"] .value-row-value')).replace(/ /g, ' ') === '18. 12. 2026 – 15. 1. 2027', 'řádek Dodání ukáže rozsah');
  ok((await R.locator('tr.nv-vybrano').count()) === 0, 'výběr se po uložení zruší');
  // výběr celé místnosti
  await R.locator('tr.nv-mistnost input').first().check();
  ok((await R.locator('tr.nv-vybrano').count()) === 3, 'zaškrtnutí místnosti vybere její položky');
  await snap('b3-pc-mistnost');
  await R.locator('.nv-akce .btn-ghost').click();

  // c) technici, typ, poznámka, zrušení
  await R.locator('[data-klic="zakazka:technik"]').click(); await snap('c1-pc-technici');
  await R.locator('.sheet-option', { hasText: 'Darina' }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await txt('[data-row="zakazka:technik"] .value-row-value')) === 'Darina Konderlová, Jakub Svoboda', 'dva technici v řádku');
  await R.locator('[data-klic="zakazka:typ"]').click(); await snap('c2-pc-typ');
  await R.locator('.sheet-option', { hasText: 'Oprava' }).click();
  ok((await txt('[data-row="zakazka:typ"] .value-row-value')) === 'Oprava', 'typ Oprava');
  await R.locator('[data-klic="zakazka:poznamka"]').click(); await snap('c3-pc-poznamka');
  await p.keyboard.type(' Dopsáno.'); await R.locator('[data-a="ulozit"]').click();
  ok((await txt('[data-row="zakazka:poznamka"] .value-row-value')).endsWith('Dopsáno.'), 'poznámka se uloží');
  // Smazat je klidné a jiné než Zrušit; potvrzuje se druhým klikem
  ok((await txt('.nv-smazat')) === 'Smazat…', 'smazání je „Smazat…"');
  const barvy = await R.locator('.nv-servis').evaluate((e) => [getComputedStyle(e.querySelector('.order-delete')).color, getComputedStyle(e.querySelector('.nv-smazat')).color]);
  ok(barvy[0] !== barvy[1], 'Zrušit je červené, Smazat šedé');
  const bz = await R.locator('.nv-servis .order-delete').boundingBox(); const bs = await R.locator('.nv-smazat').boundingBox();
  ok(bs.x - (bz.x + bz.width) > 200, 'Smazat stojí na opačném konci než Zrušit');
  await R.locator('.nv-smazat').click();
  ok((await txt('.nv-servis .btn-danger')) === 'Opravdu nenávratně smazat?', 'smazání se ptá podruhé');
  await snap('c4a-pc-smazat');
  await p.waitForTimeout(3200);
  await R.locator('[data-a="zrusit"]').click(); await snap('c4-pc-zruseni');
  ok((await txt('.sheet-title')) === 'Zrušit zakázku', 'zrušení se ptá na důvod v sheetu');
  const nahore = await R.locator('[data-a="zrusit-potvrdit"]').evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
  ok(nahore, 'potvrzení zrušení nic nepřekrývá');
  await R.locator('[data-a="zrusit-potvrdit"]').click();
  ok((await txt('.sheet-title')) === 'Zrušit zakázku', 'bez důvodu se nezruší');
  await R.locator('#nv-duvod').fill('Zákazník odstoupil.'); await p.waitForTimeout(2800);
  ok((await R.locator('#nv-duvod').inputValue()) === 'Zákazník odstoupil.', 'rozepsaný důvod přežije překreslení');
  await R.locator('[data-a="zrusit-potvrdit"]').click();
  ok((await txt('.nv-hlaska')).includes('Zákazník odstoupil.'), 'zrušená zakázka ukáže důvod');
  await snap('c5-pc-zruseno');

  // d) telefon technik: před zaměřením
  await set({ kdo: 'technik-tel', faze: 'k_zamereni', varianta: 'pred', sirka: 390, nejhorsi: false, cela: false });
  await snap('d1-tel-okno');
  const ft = await R.locator('.tech-footer').boundingBox(); const fr2 = await ram.boundingBox();
  ok(Math.abs(ft.y + ft.height - (fr2.y + fr2.height)) < 2, 'telefon: patka drží u spodního okraje okna');
  ok((await txt('.tech-footer .btn-primary')) === 'Přidat první položku', 'patka: Přidat první položku');
  await R.locator('.blocking-go', { hasText: 'Zákazník' }).click();
  ok(await R.locator('#nv-pole').evaluate((e) => e === document.activeElement && e.dataset.klic === 'zakaznik:email'), 'čip Zákazník otevře chybějící e-mail');
  await snap('d2-tel-editace');
  await p.keyboard.type('vesecka@example.cz'); await p.keyboard.press('Enter');
  await R.locator('[data-klic="zakazka:zamereni"]').click(); await snap('d3-tel-sheet-zamereni');
  ok((await R.locator('#nv-cas').inputValue()) === '09:30', 'sheet zaměření ukáže současný čas 9:30 v poli Přesný čas');
  await R.locator('#nv-cas').fill('11:30'); await R.locator('#nv-cas').dispatchEvent('change');
  ok((await txt('.sheet-picked')).replace(/\u00a0/g, ' ') === '9. 12. 2026, 11:30', 'přesný čas 11:30 jde zadat');
  await R.locator('.chip', { hasText: '14:00' }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await txt('[data-row="zakazka:zamereni"] .value-row-value')).replace(/ /g, ' ') === '9. 12. 2026, 14:00', 'zaměření: datum a čas na jednom řádku');
  // e) kancelář na telefonu: K nacenění
  await set({ kdo: 'kancelar-tel', faze: 'k_naceneni', varianta: 'prazdne', sirka: 390, cela: false });
  await snap('e1-kanc-tel');
  ok((await txt('.tech-footer .btn')) === 'Doplnit cenu zakázky', 'kancelář na telefonu: patka vede na cenu zakázky');
  ok(await R.locator('[data-row="zakazka:cenaZak"]').count() === 1, 'kancelář na telefonu vidí Cenu zakázky');
  await set({ kdo: 'technik-tel', faze: 'k_naceneni', varianta: 'spolecny', sirka: 390, cela: false });
  ok(await R.locator('[data-row="zakazka:cenaZak"]').count() === 0, 'technik řádek Cena zakázky nemá');
  ok(await R.locator('.tech-footer').count() === 0, 'technik v K nacenění nemá patku, jen hlášku Čeká na kancelář');
  await snap('e2-technik-ceka');
  // f) tužka u sloupce Dodání nastaví termín všem; rychlé volby jsou v týdnech
  await set({ kdo: 'kancelar-pc', faze: 'k_naceneni', varianta: 'prazdne', sirka: 1440, nejhorsi: true, cela: false });
  await R.locator('th.nv-datum .icon-btn').click();
  ok((await txt('.sheet-title')) === 'Termín dodání', 'tužka u sloupce Dodání otevře termín');
  ok((await txt('.nv-sheet-pozn')).replace(/\u00a0/g, ' ').startsWith('Platí pro všech 40 položek.'), 'sheet říká: Platí pro všech 40 položek');
  ok((await R.locator('.sheet .chips .chip').first().innerText()) === 'Za 2 týdny', 'rychlé volby dodání jsou v týdnech');
  await snap('f1-pc-dodani-vsem');
  await R.locator('.sheet .chips .chip', { hasText: 'Za 4 týdny' }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await R.locator('td.nv-datum .nv-chybi').count()) === 0, 'po uložení má termín všech 40 položek');
  // g) 40 položek v okně: krok je vidět bez rolování; výběr místnosti přepne lištu
  await set({ kdo: 'kancelar-pc', faze: 'k_naceneni', varianta: 'prazdne', sirka: 1440, nejhorsi: true, cela: false });
  const bar40 = await R.locator('.nv-akce').boundingBox(); const fr40 = await ram.boundingBox();
  ok(Math.abs(bar40.y + bar40.height - (fr40.y + fr40.height)) < 2 && (await txt('.nv-pocet')) === '40', '40 položek: lišta s krokem je vidět bez rolování');
  await snap('g1-pc-40-okno');
  await R.locator('tr.nv-mistnost input').nth(1).check();
  ok((await txt('.nv-akce-text')).replace(/\u00a0/g, ' ') === 'Vybráno 5 z 40', 'výběr místnosti: lišta ukazuje Vybráno 5 z 40');
  ok((await txt('.nv-akce .btn')) === 'Zadat termín dodání', 'lišta výběru nabízí Zadat termín dodání');
  await snap('g2-pc-40-vyber');
  await R.locator('thead .nv-cb input').check();
  ok((await txt('.nv-akce-text')).replace(/\u00a0/g, ' ') === 'Vybráno 40 z 40', 'zaškrtnutí v hlavičce vybere všech 40');
  // h) den montáže: Podepsat je tmavé až v den montáže, předtím bílé
  await set({ kdo: 'technik-tel', faze: 'k_montazi', varianta: 's', sirka: 390, nejhorsi: false, cela: false });
  ok(await R.locator('.tech-footer .btn').evaluate((e) => e.classList.contains('btn-secondary') && e.innerText === 'Podepsat'), 'měsíc před montáží je Podepsat bílé');
  await set({ kdo: 'technik-tel', faze: 'k_montazi', varianta: 'dnes', sirka: 390, cela: false });
  ok(await R.locator('.tech-footer .btn').evaluate((e) => e.classList.contains('btn-system')), 'v den montáže je Podepsat tmavé');
  ok((await txt('.nv-hlaska')).includes('Podpis zákazníka'), 'v den montáže hláška Chybí: Podpis zákazníka');
  await snap('h1-tel-den-montaze');
  // i) bez technika: čeká na kancelář
  await set({ kdo: 'kancelar-pc', faze: 'k_zamereni', varianta: 'bezTechnika', sirka: 1440, cela: false });
  ok(await R.locator('.nv-akce .btn').evaluate((e) => e.classList.contains('btn-primary') && e.innerText === 'Přidělit technika'), 'bez technika: zelené Přidělit technika');
  ok((await R.locator('.nv-hlaska').count()) === 1, 'bez technika není hláška Čeká na technika');
  await snap('i1-pc-bez-technika');
  await R.locator('.nv-akce .btn').click();
  ok((await txt('.sheet-title')) === 'Technici zakázky', 'Přidělit technika otevře výběr lidí');
  // j) kancelář doplní údaj za technika: řádek hlášky nezmizí
  await set({ kdo: 'kancelar-pc', faze: 'k_montazi', varianta: 'bez', sirka: 1440, cela: false });
  const y1 = (await R.locator('.nv-hlasky').boundingBox()).height;
  await R.locator('.blocking-go', { hasText: 'Termín montáže' }).click();
  await R.locator('.calendar-nav[aria-label="Další měsíc"]').click(); await R.locator('.calendar-day', { hasText: /^20$/ }).click(); await R.locator('.sheet-foot .btn').click();
  ok((await txt('.nv-hlaska')).trim() === 'Nic nechybí.', 'kancelář za technika: řádek zůstane jako Nic nechybí.');
  ok(Math.abs((await R.locator('.nv-hlasky').boundingBox()).height - y1) < 1, 'hlášky mají stejnou výšku jako před doplněním, obsah neposkočil');
  // k) technik nevidí varianty, kde není přidělený
  await set({ kdo: 'technik-tel', faze: 'k_zamereni', varianta: 'kancelar', sirka: 390, cela: false });
  ok(await p.evaluate(() => window.D02.stav.varianta) === 'zamereno', 'technik: varianta Měří kancelář se nenabízí');
  ok((await p.locator('#nv-ovladani [data-o="varianta"]').count()) === 2, 'technik má v K zaměření jen dvě varianty');
  // l) „Ukaž u 40 položek" z textu
  await p.locator('.st-ukaz', { hasText: 'Ukaž u 40 položek' }).click(); await p.waitForTimeout(700);
  ok(await p.evaluate(() => window.D02.stav.nejhorsi && !window.D02.stav.cela && window.D02.stav.kdo === 'kancelar-pc'), 'Ukaž u 40 položek přepne na nejhorší případ v okně');
  await p.locator('.st-ukaz', { hasText: 'Ukaž tři hlášky' }).click(); await p.waitForTimeout(700);
  ok(await p.evaluate(() => !window.D02.stav.nejhorsi), 'další Ukaž se vrátí k běžným datům');
  console.log(log.join('\n')); console.log('chyby konzole:', errs.length ? errs.join(' | ') : 'žádné');
  await b.close();
  process.exit(log.some((l) => l.startsWith('FAIL')) || errs.length ? 1 : 0);
})().catch((e) => { console.log(log.join('\n')); console.error(e); process.exit(2); });
