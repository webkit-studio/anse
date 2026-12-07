# Anse — interní aplikace pro zakázky

Interní nástroj pro FWDS Europe, a.s. (značka Anse): technici v terénu vyplňují
produktové formuláře stínicí techniky z telefonu, kancelář objednává. Priority
v tomto pořadí: **1) rychlost vyplnění formuláře, 2) jednoduchost,
3) spolehlivost dat, 4) škálovatelnost formulářů.**

Vývoj jede **štafetou**: koordinátor + session po GitHub issues
(`docs/pipeline.md` = protokol, `docs/koordinator.md` = role koordinátora).
Projekt v Dashboardu Webkit.Studio (`projects:anse`). Tento soubor drží
jen build konvence.

## Stack

- Vite + React 18 + TypeScript (strict) · react-router · TanStack Query
- Čisté CSS s custom properties (`src/styles/tokens.css`) — žádný CSS framework
- Netlify: SPA + funkce (`netlify/functions/api.ts` = celé API přes `/api/*`,
  `export.ts` = PDF/XML přes `/export/*` — cesty MUSÍ zůstat disjunktní,
  `ping.ts` = keepalive à 5 min + ranní hlídka stojících zakázek)
- Postgres na Supabase free — připojení výhradně ze serveru přes `postgres.js`
  (transaction pooler, `prepare: false`); klient s DB nikdy nemluví přímo

## Příkazy

```bash
npm run dev            # Vite na :5173 (proxuje /api na :8788)
npm run dev:api        # lokální API server na :8788 (stejný handler jako Netlify funkce)
npm run build          # tsc --noEmit && vite build
npm test               # Vitest (form-engine, server)
npm run test:e2e       # Playwright smoke (mobil + desktop) — vyžaduje lokální
                       # Postgres (viz níže) + proběhlý migrate a seed; nastaví
                       # testovací kódy 111111/999999 (jen proti localhost DB).
                       # V sandboxu: PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium
npm run validate:definitions   # zod kontrola JSON definic formulářů
npm run migrate        # aplikuje db/migrations/*.sql (DIRECT_DATABASE_URL)
npm run seed           # uživatelé + typy produktů + definice (DIRECT_DATABASE_URL)
```

Env proměnné: viz `.env.example`. Secrets nikdy s prefixem `VITE_` (nesmí do bundle).

Lokální Postgres bez Dockeru (sandbox): initdb + pg_ctl pod neprivilegovaným
uživatelem, port 5433, DB `anse` — connection string
`postgres://postgres@localhost:5433/anse` do `.env` (DATABASE_URL i DIRECT_DATABASE_URL).

## Architektonická pravidla

- **Vše přes `/api/*`** — jediná Netlify funkce (`server/handler.ts` router).
  Žádné přímé volání DB nebo třetích stran z klienta.
- `shared/` je čisté (bez IO, bez Node API) — importuje ho klient i server.
  Validace formulářů běží identicky na obou stranách (`shared/form-engine/`).
- Server **nikdy nevěří klientovi**: params se revalidují proti připnuté verzi
  definice, `position` a `product_type_id` přiděluje server, role se kontroluje
  per routa.
- **Přihlášení** (L01, migrace 018): JWT v HttpOnly cookie na 90 dní,
  klouzavá obnova. Token nese `sv` = `users.session_version`; server ho
  u každého requestu porovná přes cache uživatelů (`sessionUser()`
  v `server/auth.ts`, nejvýš 60 s). Reset nebo změna kódu a deaktivace
  verzi zvýší → odhlášení ze všech zařízení (vlastní reset nechá zařízení,
  ze kterého proběhl). Token bez `sv` = 0. `/api/login` a `/api/me` na
  sloupci nestojí (záložní dotaz). Klient na jakékoli 401 vynuluje `me`
  a pošle na přihlášení (`App.tsx`). Login je `<form>`, pole `type=password`
  + `autocomplete=current-password` a skryté `username` „Anse" kvůli
  klíčence a Face ID; po přihlášení skutečná navigace — nevracet na
  `one-time-code` ani SPA `navigate`. Pole je textové (ne `numeric`):
  6. číslice a doplněný kód odesílají hned (`samoOdeslat` v
  `shared/codes.ts`), ručně psaný vlastní kód tlačítkem „Přihlásit".
  **Odhlášení** (L02): Zprávy → ⚙ Nastavení → Odhlásit (každý; technik
  jinou cestu nemá) a levá navigace kanceláře, obojí `useOdhlasit`
  v `Shell.tsx`: po `POST /api/logout` nejdřív `navigate(…, flushSync)` na
  přihlášení (stará stránka nesmí jít do back-forward cache se zakázkami),
  pak skutečná navigace `location.replace("/login")`. Rozepsané položky
  (`anse-draft:*` v localStorage) odhlášení smaže — když nějaké jsou, napřed
  se zeptá; maže až po úspěšném `POST /api/logout` (H01).
- **Vlastní kód** (S05, migrace 019): Nastavení → Přihlašovací kód
  (`/nastaveni/kod`, technik ze Zprávy → ⚙ Nastavení), `PUT /api/me/code`.
  Kód je 6 číslic (vygenerovaný) nebo 8–64 znaků (vlastní, **nesmí
  začínat šesti číslicemi** — šest číslic je tak vždy vygenerovaný kód);
  ukládá se malými písmeny, login velikost nerozlišuje (`normalizujKod`).
  Změna chce současný kód, slabý i obsazený kód mají **stejnou hlášku**
  (`KOD_NEJDE_POUZIT`) a **každý pokus** (i úspěšný) jde do společného
  limitu s loginem dřív, než se cokoli porovná (`consumeAttempt` v
  `server/auth.ts`) — řetěz úspěšných změn by jinak zkoušel cizí kódy
  zdarma. Chyba je 400 s `pole`, nikdy 401 (klient by odhlásil). Změna zvedá `session_version`,
  aktuální zařízení dostane nový cookie. Kancelář vlastní kód **nevidí**
  (`code: null`, `vlastni_kod`), reset ho nahradí 6místným. DB chyby nesou
  kód v `detail` — v routě se nelogují.
- Role: `technik` (nezávislý dodavatel, vidí jen svoje zakázky) a `kancelar`
  (vidí vše). **Cenu zakázky pro zákazníka server technikovi vůbec neposílá** —
  není to jen skryté v UI (`orderCols()` v `server/routes/orders.ts`).
- Fáze zakázky (jen vpřed, žádné vracení): `k_zamereni` → `k_naceneni` →
  `k_montazi` → `k_fakturaci` → `hotovo`, plus `zruseno` mimo linku. Technik
  posouvá terénní kroky (odeslat k nacenění, namontováno), nacenění, objednávku
  a fakturaci dělá kancelář — viz `ALLOWED_PHASE_TRANSITIONS` v `shared/types.ts`.
  Jediná cesta zpět je obnova zrušené zakázky kanceláří (`POST …/restore`,
  vrací do fáze z auditu). Tóny odznaků se počítají per role (`phaseTone`) —
  každá role vidí, co čeká na ni.
- Zakázka **vždy patří kontaktu**; kontakt je databáze čísel s příznakem
  `fresh` („ozvat se", rozsvícení vyžaduje poznámku proč) a přidělením
  `assignee_ids` — **klidně víc lidí** (jdou měřit spolu; technik vidí
  v odznaku/Dnes jen svoje). Technik-zakladatel se přiděluje sám; kancelář
  přiděluje vědomě (default nikdo). Zakázka má taky `assignee_ids`, při založení
  je převezme z kontaktu; vidí a edituje ji každý přidělený, odškrtnutý ji
  ztratí. Notifikaci dostanou jen nově přidaní (`novy_kontakt`, `nova_zakazka`).
  Kdo měří, nemusí montovat: kancelář v K nacenění vybírá „Kdo montuje"
  (stejné `assignee_ids`) a „Objednáno" bez přiděleného neprojde
  (`blockingFor`). Staré sloupce `assigned_to` / `assignee_id` smazala migrace 015.
- Položky zadává i kancelář (stejný formulář, žádná dvojí role) — v detailu
  zakázky ve fázi K zaměření je „Přidat položku"; server omezuje jen technika
  na jeho zakázky (`assertOwnOrder`).
- **Typ zakázky** `orders.kind` = `nova` | `oprava` (migrace 016): volí se
  při založení (sheet „Termín zaměření", výchozí Nová), mění ho kancelář
  i přidělený technik, u hotové a zrušené zakázky ne (`typJdeZmenit`).
  Odznak má jen oprava (`KindBadge`, info modrá); montážní list PDF má
  rámeček OPRAVA. U opravy „Přidat položku" rovnou nabídne typ Oprava.
- **Kalendář** (S04, migrace 017): každý uživatel má v Nastavení → Kalendář
  osobní odkaz na odebíraný kalendář `GET /api/calendar/:token.ics` (bez
  session, `no-store`; token 256 bitů v `users.calendar_token`, přegenerování
  přepíše starý). Feed = zakázky, kde je uživatel v `assignee_ids` (i kancelář),
  zaměření a montáž, **bez cen**, bez zrušených, hotové 30 dní. Neplatný token
  = stejná 404 jako neexistující adresa; token se **nikdy neloguje**. Skládání
  ICS je čisté v `shared/kalendar.ts` (RFC 5545, TZID Europe/Prague), routy
  v `server/routes/calendar.ts`. U termínu v detailu je ikona „Přidat do
  kalendáře" (`ValueRow kalendar=`, `.ics` jedné události). Technik se na
  stránku dostane ze Zprávy → ⚙ Nastavení.
- **Galerie** (`src/components/Galerie.tsx`): fotka patří buď kontaktu
  (`kind = klient`, od zákazníka — jde přidat už při založení kontaktu), nebo
  zakázce (zaměření, závada, realizace). Výpis `GET /api/photos?contact_id|order_id`
  posílá jen popisy, obrázek jde z `/api/photos/:id/img` (cache napořád) —
  base64 se do výpisů neposílá kvůli limitu velikosti odpovědi funkce.
- **Termín dodání po dodavatelích** (`order_dodani`, `server/dodani.ts`,
  čistá pravidla `shared/dodani.ts`): dodavatelé se odvozují z položek
  (podkategorie → výrobce, bez výrobce = „Ostatní"), tabulka drží jen zadané
  termíny. `orders.term_dodani` je nejpozdější z nich a přepočítává ho server
  (změna termínu, přidání/smazání položky) — nikdy ho nezapisuj napřímo.
  Kancelář mění termíny přes `PUT /api/orders/:id/dodani` (K nacenění
  i K montáži); v K montáži jde přiděleným `zmena_dodani`.
- Fakturační adresa je příznak `addr_fakt_same` (odvozuje se z montážní),
  ne kopie textu.
- Co brání posunu dál, počítá server (`blockingFor()`); UI to jen vypisuje.
  V K montáži se „Podpis zákazníka" hlásí až po termínu montáže (H01).
- **Ceny** (`price_customer`, `price_montage`) jsou v DB text, historicky ručně
  psaný. Nové hodnoty jdou přes kontrakt (`castka()` v `shared/api-contracts.ts`):
  čárka i tečka, nejvýš 2 desetinná místa, ukládá se jednotně („30806.50").
  Čte se jen `castkaHalere`, zobrazuje `money()` („30 806,50 Kč") — i v PDF;
  SQL součty ve statistikách parsují stejně. „Cena práce" blokuje, dokud není
  > 0; „Cena zakázky" smí být 0, ne text (H01).
- Technikovo „Vše" v Zakázkách = Moje (K zaměření, K montáži) + Čeká
  (jen K nacenění), filtr `aktivni`; K fakturaci, hotové a zrušené jen v Archivu.
- **Konfigurátor** (`shared/konfigurator/`, čistý modul): produkty se schématem
  naměřeným z konfigurátorů dodavatelů (`podklady/data/*`). Dodavatelé a jejich
  weby žijí v `shared/dodavatele.ts`; Neva je napojená bez pravidel závislostí
  (podklad je nezměřil), takže se její formulář chová jako plochý seznam. Podkategorie
  s `konfig_key` nemá definici v DB — klient stahuje schéma přes
  `GET /api/konfigurator/:key`, vyhodnocení pravidel i validace běží identicky
  na obou stranách (server nevěří klientovi). Seed je zakládá **neaktivní**,
  zapíná je kancelář v Nastavení → Produkty. Repo je veřejné — podklady NESMÍ
  obsahovat ceny, marže ani jiná obchodní data dodavatelů.
- **Objednávka do portálu Jack Westu** (`shared/jw-csv.ts`): kancelář stáhne
  v detailu zakázky CSV a naimportuje ho v portálu místo ručního přepisování.
  Jeden soubor = jeden výrobek (každý má jinou masku), tvar souboru drží vzor
  od výrobce v `podklady/data/jack-west/csv-import/` a test ho skládá znovu
  a porovnává. Import má JW zapnutý jen u ESD, PD, SEL-13 a SEL-15
  (`JW_CSV_VYROBKY`) — jinde se tlačítko nenabízí. Podrobně
  `docs/jackwest-import-csv.md`.
- **Návody** (`navody/`): montážní podklady z veřejného webu výrobce, servírují
  se staticky na `/navody/*` (vite plugin je kopíruje do dist; Netlify soubor
  vyhraje nad SPA fallbackem). Párování podkategorie → slug drží
  `src/navody-mapa.json`; chybějící soubor = klidná hláška, ne chyba.
- Přechody stavů zakázky jsou compare-and-swap (`WHERE status = $expected`),
  editace hlavičky/položek optimistický zámek přes `updated_at` → při konfliktu
  409 a klient nabídne obnovení.
- Notifikace mají dva kanály: in-app (tabulka `notifications`, nevypíná se)
  a e-mail podle `notif_prefs` per uživatel a událost (`server/notify.ts`,
  `server/email.ts`, Resend). Odesílá se výhradně z
  „Anse Aplikace <zpravy@anse.webkit.studio>" — rozhodnutí zadavatele,
  `anse.cz` se pro odesílání používat nebude a v Resendu ověřená není.
  `RESEND_FROM` je jen nepovinný přepis; doména odesílatele MUSÍ být v Resendu
  ověřená, jinak zprávu odmítne. Předmět nese jen událost a zakázku, bez
  prefixu — jméno appky je vidět u odesílatele. Kancelář má navíc společnou
  adresu a vlastní přepínače událostí v Nastavení → Notifikace. Odeslání nikdy
  neshodí požadavek — bez `RESEND_API_KEY` se přeskočí. Události jsou
  v `NOTIF_EVENTS`; zprovoznění e-mailů viz `docs/notifikace-resend.md`.
- UI texty **výhradně česky**, chybové hlášky přímo u pole. Kdo má jednat,
  se píše **„Čeká na …"**, nikdy „na tahu". Touch targety
  min. 48 px (`--tap`), číselná pole `inputmode="numeric"/"decimal"`,
  fonty inputů min. 16 px (jinak iOS zoomuje).
- Zelená `--c-green` (#0DC28B) se nepoužívá jako barva textu na bílé
  (nedostatečný kontrast) — jen plochy/akcenty; text na zelené je `--c-ink`,
  zelený text/odkazy řeší tmavá `--c-green-deep`.

## Jak přidat / upravit produkt (bez zásahu do kódu)

Katalog má dvě úrovně: **produkt** (Okenní síť) → **podkategorie**
(Jack West · SEL 15). Definice formuláře i výrobce visí na podkategorii.

1. Uprav/přidej JSON v `db/seeds/definitions/` a zapiš ho k podkategorii
   v `db/seeds/product-types.json` (schéma: `shared/form-schema.ts`,
   vzor: `sel15.v1.json`). Skupiny zrcadlí editor výrobce; `options[].value` =
   kód výrobce pro export, `label` česky.
2. `npm run validate:definitions` — musí projít.
3. `npm run seed` — vytvoří **novou verzi** definice (definice jsou po prvním
   použití immutable; staré položky se dál vykreslují podle své verze).
4. Poznámka položky je vestavěná (`items.note`) — do definic se nepřidává,
   renderer ji vykresluje vždy na konci. Pravidlo `requireNote` ji umí vynutit.
5. Chybějící číselné limity nechávej `null` (bez validace), selecty bez
   dodaných možností označ `"tbd": true` — pole se vykreslí neaktivní
   s popiskem „doplní se".

## Bezpečnostní trade-offy (vědomá rozhodnutí)

- Přihlašovací kódy jsou v DB **plaintext**: admin je musí zobrazovat a
  spravovat; hash 6místného prostoru (10^6) je proti offline útoku divadlo.
  Vlastní kódy (S05) jsou plaintext taky — kancelář je v appce nevidí, ale
  kdo má přístup k DB nebo záloze, ano. Uživatel si může zvolit heslo,
  které má i jinde; při předání zmínit.
  Ochrana: kódy generuje server náhodně, unikátní, vystavené jen admin routám,
  nikdy v logách; login má rate-limit per IP + globální pojistku.
- Session na 90 dní: ukradená cookie (HttpOnly, Secure, SameSite=Lax) platí
  až do resetu kódu nebo vypnutí účtu kanceláří. „Odhlásit" maže jen cookie
  v daném zařízení; odhlášení všude = nový kód v Nastavení → Účty (L01).
- RLS deny-all + `REVOKE` na všech tabulkách (migrace 001) — anon/authenticated
  klíče Supabase jsou k ničemu i při úniku; service přístup jde jen přes pooler
  connection string v env funkcí.
- PII zákazníků prochází přes Netlify funkce v US (free tier) do EU DB —
  vědomý accept kvůli nulovým nákladům, zmínit při předání.

## Provozní runbook

- **Supabase pauza** (free tier, ~7 dní bez aktivity): brání jí denní `ping`
  funkce; kdyby přesto pauzlo → Supabase dashboard → Restore/Resume.
- **Zálohy**: noční `pg_dump` přes GitHub Actions (`.github/workflows/backup.yml`),
  artefakt 90 dnů. Obnova: `psql $DIRECT_DATABASE_URL < dump.sql`.
- **Deploy**: hotová práce jde VŽDY rovnou do produkce — commit na vývojovou
  větev, hned merge do `main` a push (`main` = produkce, bez PR a bez čekání
  na schválení; rozhodnutí zadavatele „vše rovnou na produkci“). Po pushi
  ověřit, že se nová verze opravdu servíruje — asset v `/` obsahuje nový kód
  a `/api/me` vrací 401, ne 5xx; deploy bez kontroly není hotový.
  Záložky otevřené přes nasazení běží starý kód proti novému API — lišta
  „Je tu nová verze" (`src/components/NovaVerze.tsx`) je vyzve k obnovení.
  Změna tvaru API proto dorazí ke všem až po jejich kliknutí.
  Malé commity s popisem česky nebo anglicky, konzistentně.
- **Rollback za S05** (deploy před migrací 019): starý kód by vlastní kódy
  ukázal kanceláři v Účtech a jejich majitelé by se nepřihlásili (starý
  login bere jen 6 číslic) → před rollbackem jim kancelář vydá nový kód.
- **Migrace + seed běží v Netlify buildu** (idempotentní) — úprava JSON definice
  → push → deploy = nová verze v DB. První seed: nastav `SEED_ADMIN_CODE`
  (6 číslic) v Netlify env → kód pro Lukáše, ostatní kódy se zobrazí v admin UI
  a nikdy nejdou do logů; bez této proměnné se kódy jednorázově vypíšou do
  build logu (fallback, ať se jde přihlásit).

## Štafeta a úkoly

- Zadání každé session je celé v GitHub issue, protokol v `docs/pipeline.md`
  (kroky 0–8, brány před merge, lane). Stav v `docs/roadmap.md`,
  rozhodnutí v `docs/decisions.md`.
- Zásadní rozhodnutí (stack, model, scope): navrhnout Lukášovi přes
  koordinátora, schválená zapsat do `docs/decisions.md`.
- Notion je jen archiv, nic tam nezapisuj.
