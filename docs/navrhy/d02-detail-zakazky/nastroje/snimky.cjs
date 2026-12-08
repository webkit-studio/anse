// Projde všechny stavy × šířky návrhu, změří geometrii a (volitelně) uloží snímky.
//   PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium node nastroje/snimky.cjs <složka> [--snimky=vse|vyber|zadne] [--url=…]
// Napřed: python3 nastroje/sestav.py --lokalne
// Snímky se fotí v režimu „Celá stránka" (bez vnitřního posuvu), rámeček 1:1.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'snimky';
const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || `--${n}=${d}`).split('=')[1];
const SNIMKY = arg('snimky', 'vyber');
const URL = arg('url', 'file://' + path.resolve(__dirname, '..', 'nahled.html'));

const STAVY = [
  ['k_zamereni', 'zamereno'], ['k_zamereni', 'pred'], ['k_zamereni', 'kancelar'], ['k_zamereni', 'bezTechnika'],
  ['k_naceneni', 'prazdne'], ['k_naceneni', 'spolecny'], ['k_naceneni', 'rozpracovano'], ['k_naceneni', 'vyplneno'],
  ['k_montazi', 'bez'], ['k_montazi', 's'], ['k_montazi', 'posun'], ['k_montazi', 'dnes'],
  ['k_fakturaci', ''], ['hotovo', ''], ['zruseno', ''],
];
/* Zakázku, kde není přidělený, technik v appce nevidí. */
const JEN_KANCELAR = ['kancelar', 'bezTechnika'];
const KDO = { 'kancelar-pc': [1024, 1280, 1440, 1920], 'kancelar-tel': [320, 360, 390, 430], 'technik-tel': [320, 360, 390, 430] };

/* Běží ve stránce. Vrací { chyby, varovani, mira }. */
function kontrola() {
  const chyby = [], varovani = [];
  const ram = document.querySelector('#nv-ram');
  const obsah = document.querySelector('#nv-obsah');
  const R = ram.getBoundingClientRect();
  const touch = ram.classList.contains('vp-touch');
  const kdo = (el) => (el.getAttribute('aria-label') || el.textContent || el.className).trim().replace(/\s+/g, ' ').slice(0, 40);
  if (obsah.scrollWidth > obsah.clientWidth + 1) chyby.push(`obsah přetéká do strany (${obsah.scrollWidth} > ${obsah.clientWidth})`);
  for (const el of obsah.querySelectorAll('*')) {
    if (el.closest('.table-wrap') && !el.classList.contains('table-wrap')) continue;
    if (el.closest('.toast-stack')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right > R.right + 1 || r.left < R.left - 1) { chyby.push(`mimo rámeček: <${el.tagName.toLowerCase()} .${el.className}> ${kdo(el)}`); break; }
  }
  let minHodnota = 9999;
  for (const row of obsah.querySelectorAll('.value-row')) {
    const jm = row.querySelector('.value-row-label').textContent;
    const karta = row.parentElement.getBoundingClientRect();
    const rr = row.getBoundingClientRect();
    if (Math.abs(rr.width - karta.width) > 1) chyby.push(`řádek „${jm}" nevyplní kartu (${Math.round(rr.width)} z ${Math.round(karta.width)})`);
    const act = row.querySelector('.value-row-actions');
    const ar = act.getBoundingClientRect();
    if (Math.abs(ar.right - rr.right) > 1) chyby.push(`akce řádku „${jm}" nejsou u pravého okraje`);
    const je = [...act.children].map((k) => k.classList.contains('icon-btn'));
    const prvni = je.indexOf(true);
    if (prvni >= 0 && je.slice(prvni).includes(false)) chyby.push(`řádek „${jm}": prázdný slot vpravo od ikony (ikona visí)`);
    for (const b of act.querySelectorAll('.icon-btn')) {
      const br = b.getBoundingClientRect();
      if (br.right > rr.right + 1 || br.left < rr.left - 1) chyby.push(`ikona mimo řádek „${jm}"`);
      if (touch && (br.width < 44 || br.height < 44)) chyby.push(`ikona v řádku „${jm}" má ${Math.round(br.width)}×${Math.round(br.height)} px`);
    }
    const vr = row.querySelector('.value-row-value').getBoundingClientRect();
    // Poznámka má text pod akcemi; překryv je chyba jen na stejném řádku.
    if (vr.right > ar.left + 1 && vr.top < ar.bottom - 1 && vr.bottom > ar.top + 1) chyby.push(`hodnota řádku „${jm}" zasahuje do akcí`);
    minHodnota = Math.min(minHodnota, Math.round(vr.width));
    // Hodnota je sloupcový flex: víc potomků by se naskládalo pod sebe (rozsah dat na tři řádky).
    if (!row.classList.contains('value-row-editing') && row.querySelector('.value-row-value').children.length !== 1) chyby.push(`hodnota řádku „${jm}" má víc bloků pod sebou`);
    if (jm === 'Termín dodání' && vr.width >= 215 && vr.height > 30) chyby.push(`rozsah dodání se zalomil, i když má ${Math.round(vr.width)} px`);
  }
  for (const el of obsah.querySelectorAll('.nv-nb')) if (el.getClientRects().length > 1) chyby.push(`zalomené datum nebo částka: „${el.textContent}"`);
  const hl = [...obsah.querySelectorAll('.nv-hlaska')].map((h) => Math.round(h.getBoundingClientRect().height * 10) / 10);
  hl.forEach((h, i) => { if (h !== 48) varovani.push(`hláška ${i + 1} má ${h} px (čipy se zalomily)`); });
  // Ikona hlášky sedí na prvním řádku textu, i když se hláška zalomí.
  for (const h of obsah.querySelectorAll('.nv-hlaska')) {
    const ik = h.querySelector(':scope > svg').getBoundingClientRect();
    // Text je blok s odsazením: střed prvního řádku = horní okraj + odsazení + půl řádku.
    const sp = h.querySelector('.nv-hlaska-telo > span'), cs = getComputedStyle(sp);
    const stredRadku = sp.getBoundingClientRect().top + parseFloat(cs.paddingTop) + parseFloat(cs.lineHeight) / 2;
    const d = Math.abs(ik.top + ik.height / 2 - stredRadku);
    if (d > 2.5) chyby.push(`ikona hlášky je ${Math.round(d)} px mimo první řádek`);
  }
  // Název položky ani její druhý řádek se na telefonu neořezávají.
  for (const el of obsah.querySelectorAll('.item-row .card-title, .item-row .card-sub')) if (el.scrollWidth > el.clientWidth + 1) chyby.push(`oříznutý text položky: ${kdo(el)}`);
  // Oranžové „nezadáno" vidí jen ten, kdo údaj doplňuje.
  const st = window.D02.stav;
  if (st.kdo === 'technik-tel' && st.faze === 'k_naceneni' && obsah.querySelector('.nv-chybi')) chyby.push('technik vidí oranžové „nezadáno", které nemůže doplnit');
  // Zrušit a Smazat nesmí vypadat stejně.
  const smaz = obsah.querySelector('.nv-smazat'), zrus = obsah.querySelector('.nv-servis .order-delete');
  if (smaz && zrus && getComputedStyle(smaz).color === getComputedStyle(zrus).color) chyby.push('Smazat a Zrušit mají stejnou barvu');
  if (touch) for (const el of obsah.querySelectorAll('button, a.btn, a.card-link, .back-btn, a.disclosure')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height < 43.5 && !el.disabled) chyby.push(`dotykový cíl ${Math.round(r.height)} px: ${kdo(el)}`);
  }
  for (const el of obsah.querySelectorAll('input:not([type=checkbox]), textarea, select')) if (parseFloat(getComputedStyle(el).fontSize) < 16) chyby.push('pole s písmem pod 16 px');
  if (/na tahu/i.test(obsah.innerText)) chyby.push('text „na tahu"');
  for (const b of obsah.querySelectorAll('.btn')) if (b.getBoundingClientRect().height > 62) chyby.push(`tlačítko se zalomilo: ${kdo(b)}`);
  for (const t of obsah.querySelectorAll('.table-wrap')) if (t.scrollWidth > t.clientWidth + 1) varovani.push(`tabulka se posouvá do strany (${t.scrollWidth} > ${t.clientWidth})`);
  const titul = obsah.querySelector('.office-title, .t-title');
  if (titul && titul.scrollWidth > titul.clientWidth + 1) chyby.push('jméno v hlavičce přetéká');
  const karty = [...obsah.querySelectorAll('.nv-dve > .card')].map((k) => k.getBoundingClientRect());
  if (karty.length === 2 && Math.abs(karty[0].top - karty[1].top) < 1 && Math.abs(karty[0].height - karty[1].height) > 1) chyby.push('karty vedle sebe nejsou stejně vysoké');
  for (const el of obsah.querySelectorAll('.nv-akce .btn, .tech-footer .btn')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > R.bottom + 1) chyby.push('tlačítko kroku je pod rámečkem');
  }
  if (document.documentElement.scrollWidth > window.innerWidth) chyby.push('stránka návrhu je širší než okno');
  return { chyby, varovani, mira: { hlasky: hl.length, minHodnota, vyska: Math.round(R.height) } };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: 2000, height: 1200 }, deviceScaleFactor: 1 });
  const konzole = [];
  p.on('console', (m) => m.type() === 'error' && konzole.push(m.text()));
  p.on('pageerror', (e) => konzole.push('CHYBA SKRIPTU: ' + e.message));
  await p.goto(URL);
  await p.waitForFunction(() => window.D02 && document.fonts.status === 'loaded');
  await p.waitForTimeout(400);
  const vysledky = [];
  let snimku = 0;
  for (const [kdo, sirky] of Object.entries(KDO)) for (const [faze, varianta] of STAVY) for (const nejhorsi of [false, true]) for (const sirka of sirky) {
    if (kdo === 'technik-tel' && faze === 'k_zamereni' && JEN_KANCELAR.includes(varianta)) continue;
    await p.evaluate((s) => window.D02.nastav(s), { kdo, faze, varianta, sirka, nejhorsi, cela: true });
    await p.waitForTimeout(40);
    const k = await p.evaluate(kontrola);
    const jmeno = [kdo, faze, varianta, sirka, nejhorsi ? 'nejhorsi' : ''].filter(Boolean).join('-');
    vysledky.push({ jmeno, ...k });
    const hlavni = sirka === 1440 || sirka === 390;
    if (SNIMKY === 'vse' || (SNIMKY === 'vyber' && (hlavni || nejhorsi))) {
      await p.locator('#nv-ram-obal').screenshot({ path: path.join(OUT, jmeno + '.png') });
      snimku++;
    }
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'kontrola.json'), JSON.stringify(vysledky, null, 1));
  const sChybou = vysledky.filter((v) => v.chyby.length);
  const sVar = vysledky.filter((v) => v.varovani.length);
  console.log(`stavů × šířek: ${vysledky.length}, snímků: ${snimku}, s chybou: ${sChybou.length}, s varováním: ${sVar.length}, chyby v konzoli: ${konzole.length}`);
  const pocty = {};
  for (const v of vysledky) for (const c of v.chyby) { const klic = c.replace(/\d+/g, 'N'); (pocty[klic] = pocty[klic] || []).push(v.jmeno); }
  for (const [c, kde] of Object.entries(pocty)) console.log(`CHYBA ${kde.length}× ${c}  např. ${kde[0]}`);
  const vp = {};
  for (const v of vysledky) for (const c of v.varovani) { const klic = c.replace(/\d+(\.\d+)?/g, 'N'); (vp[klic] = vp[klic] || []).push(v.jmeno); }
  for (const [c, kde] of Object.entries(vp)) console.log(`varování ${kde.length}× ${c}  např. ${kde.slice(0, 3).join(', ')}`);
  if (konzole.length) console.log('konzole:', [...new Set(konzole)].slice(0, 5).join(' | '));
  process.exit(sChybou.length || konzole.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
