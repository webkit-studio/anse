# D02 · Návrh detailu zakázky

Issue #14 · 8. 12. 2026 · nahrazuje neschválený návrh D01 (`../d01-detail-zakazky/`).
Klikatelný návrh: odkaz je v komentáři issue #14 (soukromý artifact, Lukáš ho sdílí přes Share).

## Co se navrhuje

- **Řádky s akcemi všude.** Údaje zakázky (zaměření, dodání, montáž, technik, cena zakázky,
  cena práce, typ, číslo faktury, poznámka) jsou řádky `ValueRow` s tužkou, stejně jako zákazník.
  PC od 1280 px: karty Zakázka a Zákazník vedle sebe. Užší okno a telefon: pod sebou.
- **Stav jednou.** PC: osa kroků nad kartami. Telefon: odznak v horní liště (jako dnes).
- **Upozornění nad obsahem.** Jedna hláška na druh, 48 px, pořadí: co brání posunu →
  na koho se čeká → informace. Čip se jmenuje jako řádek, kam vede.
- **Hlavní krok dole.** Telefon: patka (jako dnes). PC: lepivá lišta `.nv-akce` místo pravého
  panelu. Tlačítko říká další krok; zelené je jen tehdy, když zakázka čeká na toho, kdo se dívá.
- **Termín dodání po položkách.** Tužka v řádku Termín dodání a u sloupce Dodání nastaví
  společný termín. V tabulce položek se zaškrtnou položky nebo místnosti a lišta dole
  nabídne „Zadat termín dodání".
- **Zrušení a smazání.** Zrušení se ptá na důvod v sheetu. Smazání je šedé „Smazat…" na
  opačném konci než Zrušit a potvrzuje se druhým klikem.
- **Místa pro ikony podle karty** (příčina chyby z telefonu ve v4): Zakázka 2, Zákazník 3 na PC
  a 2 na telefonu. Akce se řadí od pravého kraje, tužka je vždy poslední.

Obhajoba (připomínky 1–12, čtyři zvažované směry, ústupky, 4 otázky, řez na S06–S08) je
v artifactu a v `zdroj/stranka.html`.

## Soubory

| Soubor | Co to je |
|---|---|
| `index.html` | zdroj artifactu, sestavený (needitovat ručně) |
| `zdroj/stranka.html`, `stranka.css` | text návrhu a vzhled stránky kolem náhledu |
| `zdroj/navrh.css` | **nové styly appky**, psané s `@media` a tokeny – stavba je vezme do `src/styles/ui.css` |
| `zdroj/navrh.js` | klikatelný náhled: data, pravidla hlášek a kroků, vykreslení (markup appky) |
| `zdroj/app.css` | styly appky z `vite build` (main a49101d), vstup pro náhled |
| `zdroj/ikony.json`, `rail.html` | ikony a levá navigace vytažené ze skutečné appky |
| `zdroj/overeno.html` | sekce „Co jsem ověřil" |
| `pred/*.png` | dnešní appka (lokální běh main a49101d, smyšlená data z D01) |
| `snimky/*.png` | výřez karty Zakázka: dnes a návrh |
| `nastroje/css-pro-nahled.py` | CSS appky → `@container`, aby náhled šel v libovolné šířce |
| `nastroje/sestav.py` | sestaví `index.html`; `--lokalne` přidá `nahled.html` s kostrou stránky |
| `nastroje/snimky.cjs` | všechny stavy × šířky: měření geometrie + snímky |
| `nastroje/klikani.cjs` | proklikání hlavních toků (60 kroků) se snímky |
| `nastroje/stranka.cjs` | stránka návrhu na PC a telefonu: není širší než obrazovka |
| `nastroje/snimky-pred.cjs`, `snimek-karty.cjs` | snímky dnešní appky a výřez karty |

## Jak to spustit

```bash
python3 nastroje/sestav.py --lokalne          # index.html + nahled.html (otevři v prohlížeči)
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium \
  node nastroje/snimky.cjs /tmp/d02-snimky --snimky=vse   # 344 kombinací, kontrola + snímky
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium node nastroje/klikani.cjs /tmp/d02-klik
PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium node nastroje/stranka.cjs /tmp/d02-stranka
```

Ve stránce je `window.D02.nastav({ kdo, faze, varianta, sirka, nejhorsi, cela })` – stejný
vstup používá ovládání i skripty.

## Proč jiný nástroj na CSS než v D01

D01 vyhodnotil media queries napevno pro 1440 a 390 px. Tady se `@media (min-width…)` převádí
na `@container`, takže rámeček náhledu reaguje na vlastní šířku (320 až 1920 px) se stejným
CSS a bez iframe. Dotyk a myš (`hover`, `pointer`) se z šířky odvodit nedají, proto jdou pod
třídy `.vp-touch` a `.vp-mouse`. Věrnost je ověřená: skutečný DOM appky v rámečku dal ve
všech devíti šířkách stejnou geometrii jako appka.

## Pro stavbu (S06–S08)

- `zdroj/navrh.css` je hotový základ. Třídy `nv-*` jsou nové, ostatní jsou z appky.
- Pravidla v `navrh.js` (`blokace`, `hlasky`, `krok`, `radkyZakazky`) jsou předloha logiky.
  V appce blokace dál počítá server (`blockingFor`); názvy čipů se sjednotí s názvy řádků.
- Kopírování u zákazníka se pod 560 px nevykresluje (dva sloty).
- Poznámka potřebuje v `ValueRow` víceřádkové pole.
- Termíny (zaměření, dodání, montáž) otevírá `DateSheet` i na PC; bublina kalendáře z panelu končí.
