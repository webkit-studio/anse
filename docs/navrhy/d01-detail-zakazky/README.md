# D01 · Návrh: přehlednější detail zakázky

Issue #10 · 7. 12. 2026 · klikatelný návrh: <https://claude.ai/artifact/1yKxHQBUWrVKXwAaYrsoR6>
(soukromý artifact, Lukáš ho sdílí přes Share).

## Co je v návrhu
- **Souhrnná karta** nahoře (PC i telefon): stav, typ, číslo, termíny zaměření – dodání – montáže,
  cena zakázky a pod ní cena práce (technik cenu zakázky nedostává), poznámka k zakázce
  (`orders.note`), u zrušené pruh s důvodem, kdo a kdy, v jakém kroku.
- **Panel** jen pro postup a akce. Kancelář v něm dělá i kroky technika (odeslat k nacenění,
  termín montáže, podpis a namontováno). Nepřidělená kancelář vidí tichý řádek „Nejsi technik
  této zakázky" a potvrzení „za technika". Tlačítko **Pohled technika** = stejná obrazovka jako telefon.
- **Termín dodání po položkách** v K nacenění: Stejný pro všechny / Po položkách, výběr položek
  i celých místností, „Vybrat zbylé bez termínu", Objednáno hlídá každou položku.
- Položky na PC po místnostech, podklady pro dodavatele sbalené, Smazat méně nápadně.

Otázky ano/ne s doporučením a návrh řezu na S06–S08 jsou v artifactu a v komentáři issue #10.

## Soubory
| Soubor | Co to je |
|---|---|
| `index.html` | zdroj artifactu (náhledy se skládají v JS z dat nahoře ve skriptu) |
| `app.css` | styly appky 1:1 z `vite build`, zúžené na `.vp-desk` (1440) a `.vp-mob` (390) |
| `pred/*.png` | snímky „před" ze skutečné appky (main 37cb13a), smyšlená data |
| `nastroje/smyslena-data.sql` | smyšlené zakázky pro snímky (jen lokální DB) |
| `nastroje/snimky-pred.cjs` | Playwright: snímky PC (kancelář) a telefon (technik) |
| `nastroje/zuzit-css.py` | převod buildnutého CSS na `app.css` (media queries vyhodnotí pro daný viewport) |

Nové prvky návrhu mají v `index.html` prefix `nv-` a stojí jen na tokenech z `src/styles/tokens.css`.
