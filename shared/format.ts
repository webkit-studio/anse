// Formátování pro české UI, e-maily i PDF. Čistá logika bez IO —
// stejné výstupy na klientu i na serveru.

const MONTHS_SHORT = ["1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.", "10.", "11.", "12."];

/** ISO datum (YYYY-MM-DD) → „20. 9. 2026". Prázdné → pomlčka. */
export function czDate(iso: string | null | undefined, fallback = "—"): string {
  if (!iso) return fallback;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])}. ${Number(m[2])}. ${m[1]}`;
}

/** Krátké datum bez roku pro seznamy — „20. 9." (rok jen když není letošní). */
export function czDateShort(iso: string | null | undefined, today = new Date()): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const year = Number(m[1]);
  const base = `${Number(m[3])}. ${MONTHS_SHORT[Number(m[2]) - 1]}`;
  return year === today.getFullYear() ? base : `${base} ${year}`;
}

/** Datum a čas změny — „20. 9. 14:20". */
export function czDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getDate()}. ${d.getMonth() + 1}. ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes(),
  ).padStart(2, "0")}`;
}

/** Česká čísla: 1 položka / 2 položky / 5 položek. */
export function czPlural(n: number, one: string, few: string, many: string): string {
  const word = n === 1 ? one : n >= 2 && n <= 4 ? few : many;
  return `${n} ${word}`;
}

export function items(n: number): string {
  return czPlural(n, "položka", "položky", "položek");
}

export function days(n: number): string {
  return czPlural(n, "den", "dny", "dní");
}

// === částky ================================================================
// Ceny se v DB drží jako text (historicky ručně psané). Nové hodnoty se ukládají
// jednotně — „30806" nebo „30806.50" — a zobrazují česky („30 806,50 Kč").

/** Celé koruny (nejvýš stovky milionů) a nejvýš 2 desetinná místa, čárka i tečka. */
const CASTKA = /^(\d{1,9})(?:[.,](\d{1,2}))?$/;

/**
 * Částka z pole nebo z DB → haléře (celé číslo, bez chyb plovoucí čárky).
 * Bere desetinnou čárku i tečku, mezery a „Kč" na konci. Prázdno nebo
 * nesmysl („dohodou", tři desetinná místa) → null.
 */
export function castkaHalere(value: string | null | undefined): number | null {
  let s = (value ?? "")
    .replace(/\s+/g, "")
    .replace(/kč$/i, "")
    .replace(/[.,]-$/, "");
  // Historický zápis s tečkami po tisících („18.400", „1.234.567") — desetinná
  // místa jsou nejvýš dvě, takže trojice za tečkou jsou vždy tisíce.
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const m = CASTKA.exec(s);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0"));
}

/** Jednotný tvar pro uložení: „30806" / „30806.50". Prázdno → "", nesmysl → null. */
export function castkaProUlozeni(value: string): string | null {
  if (!value.trim()) return "";
  const h = castkaHalere(value);
  if (h === null) return null;
  const halere = h % 100;
  return halere ? `${Math.floor(h / 100)}.${String(halere).padStart(2, "0")}` : String(h / 100);
}

/** Hodnota do editačního pole — česky s čárkou („30806,50"). */
export function castkaDoPole(value: string | null | undefined): string {
  const h = castkaHalere(value);
  // Historický ručně psaný tvar: pole dřív bralo jen číslice, nechá si je.
  if (h === null) return (value ?? "").replace(/[^\d]/g, "");
  const halere = h % 100;
  return halere ? `${Math.floor(h / 100)},${String(halere).padStart(2, "0")}` : String(h / 100);
}

/** Co jde do pole s částkou napsat: číslice a desetinná čárka / tečka. */
export function jenCastka(input: string): string {
  return input.replace(/[^\d.,]/g, "");
}

/**
 * Záložka otevřená před nasazením H01 bere z ceny jen číslice: z uložených
 * „30806.50" udělá „3080650" a uložila by je už pouhým opuštěním pole.
 * Takový zápis server odmítne (409) a klient si zakázku načte znovu.
 */
export function zapisZeStareZalozky(ulozeno: string | null | undefined, nova: string): boolean {
  const stara = (ulozeno ?? "").trim();
  return /^\d{1,9}\.\d{2}$/.test(stara) && nova === stara.replace(/\D/g, "");
}

/** Hláška u pole, když částka nedává smysl (stejná na klientu i na serveru). */
export const CASTKA_CHYBA = "Zadej částku, např. 30806 nebo 30806,50 (nejvýš 2 desetinná místa).";

function halereKc(h: number): string {
  const koruny = String(Math.floor(h / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const halere = h % 100;
  return `${koruny}${halere ? `,${String(halere).padStart(2, "0")}` : ""} Kč`;
}

/**
 * Částka: „18 400 Kč", „30 806,50 Kč"; prázdná hodnota → pomlčka.
 * Historické ručně psané tvary: „18.400" → „18 400 Kč", text se nechá.
 */
export function money(value: string | null | undefined, fallback = "—"): string {
  const raw = (value ?? "").trim();
  if (!raw) return fallback;
  const h = castkaHalere(raw);
  if (h !== null) return halereKc(h);
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits || /[a-zA-Z]/.test(raw)) return raw;
  return halereKc(Number(digits) * 100);
}

/** „před 3 dny" pro sloupec Změněno. */
export function ago(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const mins = Math.round((now.getTime() - then) / 60000);
  if (mins < 1) return "právě teď";
  if (mins < 60) return `před ${czPlural(mins, "minutou", "minutami", "minutami")}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `před ${czPlural(hours, "hodinou", "hodinami", "hodinami")}`;
  const d = Math.round(hours / 24);
  return `před ${czPlural(d, "dnem", "dny", "dny")}`;
}
