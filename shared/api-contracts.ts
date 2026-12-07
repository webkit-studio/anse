import { z } from "zod";
import { maTvarKodu, normalizujKod } from "./codes";
import { CASTKA_CHYBA, castkaProUlozeni } from "./format";
import { ORDER_KINDS, ORDER_PHASES, NOTIF_EVENTS } from "./types";

// Zod kontrakty request bodies — parsují se na serveru (nikdy nevěříme
// klientovi) a typují API klienta.

const trimmed = z.string().transform((s) => s.trim()).pipe(z.string());
const optionalText = trimmed.optional().default("");

/** YYYY-MM-DD nebo prázdno (→ null). */
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Neplatné datum.")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

/** Částka v Kč (čárka i tečka, nejvýš 2 desetinná místa) → jednotný tvar
 *  pro uložení („30806.50"). Prázdno smaže. Server nevěří klientovi. */
function castka(pole: string) {
  return z.string().transform((v, ctx) => {
    const ulozit = castkaProUlozeni(v);
    if (ulozit === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${pole}: ${CASTKA_CHYBA}` });
      return z.NEVER;
    }
    return ulozit;
  });
}

/** HH:MM nebo prázdno (→ null). */
const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Neplatný čas.")
  .nullable()
  .optional()
  .or(z.literal("").transform(() => null));

/** Vygenerovaný kód (6 číslic) nebo vlastní (8–64 znaků, S05 #7); velikost
 *  písmen nerozhoduje. Neplatný tvar se do pokusů nepočítá — nic neprozradí. */
export const loginBody = z.object({
  code: z
    .string()
    .max(200, "Neplatný kód.")
    .transform(normalizujKod)
    .pipe(z.string().refine(maTvarKodu, "Neplatný kód.")),
});

/** Změna vlastního kódu (S05 #7). Tvar, slabost a shodu kontroluje routa,
 *  aby každá chyba šla k poli, ke kterému patří. */
export const ownCodeBody = z.object({
  current: z.string().max(200, "Kód je příliš dlouhý."),
  code: z.string().max(200, "Kód je příliš dlouhý."),
});

// === kontakty ==============================================================

/** Přidělení víc lidem (Kuba s Markem jdou spolu) — bez duplicit. */
const assigneeIds = z
  .array(z.string().uuid())
  .max(20)
  .transform((ids) => [...new Set(ids)]);

/** Jméno NEBO telefon — musí se stihnout během telefonátu. */
export const contactCreateBody = z
  .object({
    name: optionalText,
    phone: optionalText,
    place: optionalText,
  })
  .refine((c) => c.name !== "" || c.phone !== "", {
    message: "Vyplň jméno nebo telefon.",
    path: ["name"],
  });

export const contactUpdateBody = z.object({
  name: trimmed.optional(),
  phone: trimmed.optional(),
  place: trimmed.optional(),
  fresh: z.boolean().optional(),
  assignee_ids: assigneeIds.optional(),
});

export const contactNoteBody = z.object({
  text: trimmed.pipe(z.string().min(1, "Napiš poznámku.")),
});

export const contactCancelBody = z.object({
  reason: trimmed.pipe(z.string().min(1, "Napiš důvod zrušení.")),
});

// === zakázky ===============================================================

const orderKind = z.enum(ORDER_KINDS, {
  errorMap: () => ({ message: "Typ zakázky je Nová, nebo Oprava." }),
});

/** Zakázka vzniká vždy z kontaktu zadáním termínu zaměření. */
export const orderCreateBody = z.object({
  contact_id: z.string().uuid(),
  /** Nová / Oprava — jedno klepnutí při založení, bez volby je nová. */
  kind: orderKind.default("nova"),
  measured_at: dateString,
  measured_time: timeString,
  /** Jen kancelář; bez něj se převezme přidělení kontaktu. */
  assignee_ids: assigneeIds.optional(),
});

export const orderUpdateBody = z.object({
  // údaje zákazníka (blokující krok technika)
  customer_name: trimmed.optional(),
  customer_phone: trimmed.optional(),
  customer_email: trimmed.optional(),
  addr_montaz: trimmed.optional(),
  addr_fakt: trimmed.optional(),
  ico: trimmed.optional(),
  dic: trimmed.optional(),
  note: trimmed.optional(),
  measured_at: dateString,
  measured_time: timeString,
  addr_fakt_same: z.boolean().optional(),
  /** Nová / Oprava — smí měnit kancelář i přidělený technik. */
  kind: orderKind.optional(),

  /** Cena práce technika — smí měnit technik i kancelář. */
  price_montage: castka("Cena práce").optional(),
  term_montaz: dateString,

  /** Jen kancelář. */
  price_customer: castka("Cena zakázky").optional(),
  term_dodani: dateString,
  invoice_no: trimmed.optional(),
  order_no: trimmed.optional(),
  assignee_ids: assigneeIds.optional(),

  expected_updated_at: z.string().min(1),
});

/** Termín dodání jednoho dodavatele zakázky (jen kancelář). */
export const dodaniBody = z.object({
  /** Klíč výrobce z položek (jackwest, suys, neva), "" = Ostatní. */
  dodavatel: z.string().max(40),
  term: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Neplatné datum."),
  expected_updated_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Neplatný čas úpravy."),
});

export const phaseBody = z.object({
  to: z.enum(ORDER_PHASES as [string, ...string[]]),
  expected: z.enum(ORDER_PHASES as [string, ...string[]]),
  /** Povinné jen při přechodu na `zruseno`. */
  reason: optionalText,
});

// === položky ===============================================================

const paramsSchema = z.record(z.string(), z.union([z.string(), z.number()]));

const roomRef = z.union([
  z.object({ id: z.string().uuid() }),
  z.object({ name: trimmed.pipe(z.string().min(1, "Vyplň název místnosti.")) }),
]);

export const itemCreateBody = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("config"),
    order_id: z.string().uuid(),
    room: roomRef,
    product_type_id: z.string().uuid(),
    subcategory_id: z.string().uuid(),
    params: paramsSchema,
    note: optionalText,
  }),
  z.object({
    kind: z.literal("oprava"),
    order_id: z.string().uuid(),
    room: roomRef,
    product_type_id: z.string().uuid(),
    /** U opravy je popis závady povinný (foto se posílá zvlášť). */
    defect_note: trimmed.pipe(z.string().min(1, "Popiš závadu.")),
    note: optionalText,
  }),
]);

export const itemUpdateBody = z.object({
  params: paramsSchema.optional(),
  note: optionalText,
  defect_note: trimmed.optional(),
  room_id: z.string().uuid().optional(),
  expected_updated_at: z.string().min(1),
});

export const roomCreateBody = z.object({
  name: trimmed.pipe(z.string().min(1, "Vyplň název místnosti.")),
});

export const roomUpdateBody = z.object({
  name: trimmed.pipe(z.string().min(1, "Vyplň název místnosti.")),
});

// === fotky a podpis ========================================================

const dataUrlImage = z
  .string()
  .max(1_400_000, "Fotka je příliš velká.")
  .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Neplatný formát obrázku.");

/** Fotka patří zakázce (zaměření, závada, realizace), nebo kontaktu (od zákazníka). */
export const photoCreateBody = z
  .object({
    order_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional(),
    item_id: z.string().uuid().nullable().optional(),
    kind: z.enum(["klient", "zamereni", "zavada", "realizace"]),
    data: dataUrlImage,
  })
  .refine((b) => !b.order_id !== !b.contact_id, {
    message: "Fotka patří buď zakázce, nebo kontaktu.",
    path: ["order_id"],
  })
  .refine((b) => (b.kind === "klient") === !!b.contact_id, {
    message: "Fotky od zákazníka patří ke kontaktu, ostatní k zakázce.",
    path: ["kind"],
  });

export const signatureBody = z.object({
  data: z
    .string()
    .max(700_000, "Podpis je příliš velký. Zkus ho nakreslit znovu.")
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/, "Neplatný formát podpisu."),
  signer_name: optionalText,
});

// === uživatelé a nastavení =================================================

export const userCreateBody = z.object({
  name: trimmed.pipe(z.string().min(1, "Vyplň jméno.")),
  role: z.enum(["technik", "kancelar"]),
  phone: optionalText,
  email: optionalText,
});

export const userUpdateBody = z.object({
  name: trimmed.pipe(z.string().min(1)).optional(),
  role: z.enum(["technik", "kancelar"]).optional(),
  phone: trimmed.optional(),
  email: trimmed.optional(),
  active: z.boolean().optional(),
  code: z.string().regex(/^\d{6}$/, "Kód musí mít přesně 6 číslic.").optional(),
});

export const settingsBody = z.object({
  admin_group_email: trimmed,
  /** Které události jdou na společnou adresu kanceláře. Chybí = default události. */
  admin_group_events: z.record(z.string(), z.boolean()).optional(),
});

// === produkty ==============================================================

export const productTypeUpdateBody = z.object({
  custom_name: trimmed.optional(),
  note_for_tech: trimmed.optional(),
  active: z.boolean().optional(),
});

export const subcategoryUpdateBody = z.object({
  custom_name: trimmed.optional(),
  note: trimmed.optional(),
  active: z.boolean().optional(),
});

// === notifikace ============================================================

const notifEventEnum = z.enum(NOTIF_EVENTS.map((e) => e.event) as [string, ...string[]]);

export const notifPrefBody = z.object({
  event: notifEventEnum,
  email: z.boolean(),
});

export const notifReadBody = z.object({
  /** Prázdné = označit všechny přečtené. */
  // coerce: id je v DB bigint a ovladač ho umí vrátit jako řetězec. Server ho
  // sice posílá jako číslo, ale ať se na tom neseknou starší otevřené záložky.
  ids: z.array(z.coerce.number().int()).optional(),
});

export type ContactCreateBody = z.infer<typeof contactCreateBody>;
export type OrderUpdateBody = z.infer<typeof orderUpdateBody>;
export type DodaniBody = z.infer<typeof dodaniBody>;
export type ItemCreateBody = z.infer<typeof itemCreateBody>;
