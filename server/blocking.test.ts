import { describe, expect, it } from "vitest";
import { dodaniRows } from "../shared/dodani";
import { BLOKACE_PATRI, ORDER_PHASES, blokaceKlic, blokaceProRoli } from "../shared/types";
import { blockingFor } from "./routes/orders";

const full = {
  assignee_ids: ["11111111-1111-1111-1111-111111111111"],
  customer_name: "Novák Jan",
  customer_phone: "606 111 222",
  customer_email: "novak@example.cz",
  addr_montaz: "Nádražní 12, Ostrava",
  price_montage: "3400",
  price_customer: "18400",
  term_dodani: "2026-09-20",
  term_montaz: "2026-09-25",
  invoice_no: "2026-0431",
};

describe("blokující kroky", () => {
  it("kompletní zakázka nic neblokuje", () => {
    for (const phase of ["k_zamereni", "k_naceneni", "k_montazi", "k_fakturaci"] as const) {
      expect(blockingFor(phase, full, 3, true)).toEqual([]);
    }
  });

  it("nepřidělená zakázka nejde poslat dál — nikdo by ji v terénu neviděl", () => {
    expect(blockingFor("k_zamereni", { ...full, assignee_ids: [] }, 3, false)).toEqual([
      "Přidělit technika",
    ]);
  });

  it("zaměření: údaje zákazníka, položka a cena práce", () => {
    expect(blockingFor("k_zamereni", { ...full, customer_email: "" }, 3, false)).toEqual([
      "Údaje zákazníka",
    ]);
    expect(blockingFor("k_zamereni", full, 0, false)).toEqual(["Aspoň jedna položka"]);
    expect(blockingFor("k_zamereni", { ...full, price_montage: " " }, 1, false)).toEqual([
      "Cena práce",
    ]);
  });

  it("cena práce musí být číslo > 0 — nula ani text k nacenění neprojde", () => {
    for (const cena of ["0", "0,00", "zadarmo", "12,345"]) {
      expect(blockingFor("k_zamereni", { ...full, price_montage: cena }, 1, false)).toEqual([
        "Cena práce",
      ]);
    }
    expect(blockingFor("k_zamereni", { ...full, price_montage: "3400.50" }, 1, false)).toEqual([]);
    expect(blockingFor("k_zamereni", { ...full, price_montage: "0.50" }, 1, false)).toEqual([]);
    // historický zápis s tečkou po tisících je platná cena
    expect(blockingFor("k_zamereni", { ...full, price_montage: "3.400" }, 1, false)).toEqual([]);
  });

  it("cena zakázky: desetinná projde, ručně psaný text ne", () => {
    expect(blockingFor("k_naceneni", { ...full, price_customer: "30806.50" }, 1, false)).toEqual([]);
    expect(blockingFor("k_naceneni", { ...full, price_customer: "dohodou" }, 1, false)).toEqual([
      "Cena zakázky",
    ]);
  });

  it("nacenění: cena zakázky a termín dodání", () => {
    expect(blockingFor("k_naceneni", { ...full, price_customer: "", term_dodani: null }, 1, false)).toEqual(
      ["Cena zakázky", "Termín dodání"],
    );
  });

  it("dva dodavatelé = dva termíny; Objednáno bez obou neprojde", () => {
    const polozky = [
      { subcategory_manufacturer: "jackwest" },
      { subcategory_manufacturer: "suys" },
    ];
    const jenJeden = dodaniRows(polozky, [{ dodavatel: "jackwest", term: "2026-11-20" }]);
    // souhrnné term_dodani je vyplněné (nejpozdější z vyplněných), přesto chybí SUYS
    expect(blockingFor("k_naceneni", full, 2, false, jenJeden)).toEqual(["Termín dodání (SUYS)"]);
    const oba = dodaniRows(polozky, [
      { dodavatel: "jackwest", term: "2026-11-20" },
      { dodavatel: "suys", term: "2026-11-27" },
    ]);
    expect(blockingFor("k_naceneni", full, 2, false, oba)).toEqual([]);
  });

  it("Objednáno bez přiděleného neprojde — montážník by se o dodání nedozvěděl", () => {
    expect(blockingFor("k_naceneni", { ...full, assignee_ids: [] }, 1, false)).toEqual([
      "Kdo montuje",
    ]);
    expect(blokaceProRoli(["Kdo montuje"], "technik")).toEqual([]);
    expect(blokaceProRoli(["Kdo montuje"], "kancelar")).toEqual(["Kdo montuje"]);
  });

  it("jeden dodavatel bez termínu = prosté „Termín dodání\"", () => {
    const rows = dodaniRows([{ subcategory_manufacturer: "jackwest" }], []);
    expect(blockingFor("k_naceneni", full, 1, false, rows)).toEqual(["Termín dodání"]);
  });

  it("technikův pohled cenu zakázky vůbec nemá, tak ji ani neblokuje", () => {
    const { price_customer, ...bezCeny } = full;
    void price_customer;
    expect(blockingFor("k_naceneni", bezCeny, 1, false)).toEqual([]);
  });

  it("montáž: bez termínu chybí jen termín, podpis přibude až po něm", () => {
    expect(blockingFor("k_montazi", { ...full, term_montaz: null }, 1, false)).toEqual([
      "Termín montáže",
    ]);
    // Podpis pořizený dřív než termín (stará data) posun nepustí — chybí termín.
    expect(blockingFor("k_montazi", { ...full, term_montaz: null }, 1, true)).toEqual([
      "Termín montáže",
    ]);
    expect(blockingFor("k_montazi", full, 1, false)).toEqual(["Podpis zákazníka"]);
    expect(blockingFor("k_montazi", full, 1, true)).toEqual([]);
  });

  it("fakturace: číslo faktury", () => {
    expect(blockingFor("k_fakturaci", { ...full, invoice_no: "" }, 1, true)).toEqual([
      "Číslo faktury",
    ]);
  });
});

// Mapa „čí je to úkol" žije v shared/types.ts, ale řetězce vyrábí blockingFor.
// Kdyby se rozešly, technik by zase viděl „Číslo faktury" — nebo naopak přišel
// o vlastní blokaci. Proto se sem sype všechno, co blockingFor umí vyslovit.
describe("blokace mají všechny určeného vlastníka", () => {
  it("žádný řetězec z blockingFor nechybí v BLOKACE_PATRI", () => {
    const prazdna = {
      assignee_ids: [],
      customer_name: "",
      customer_phone: "",
      customer_email: "",
      addr_montaz: "",
      price_montage: "",
      price_customer: "",
      term_dodani: null,
      term_montaz: null,
      invoice_no: "",
    };
    const vsechny = new Set<string>();
    // Podpis se hlásí až s termínem montáže — proto obě varianty termínu.
    for (const zakazka of [prazdna, { ...prazdna, term_montaz: "2026-09-25" }]) {
      for (const faze of ORDER_PHASES) {
        for (const podpis of [false, true]) {
          for (const pocet of [0, 1]) {
            for (const b of blockingFor(faze, zakazka, pocet, podpis)) vsechny.add(b);
            const dvaDodavatele = dodaniRows(
              [{ subcategory_manufacturer: "jackwest" }, { subcategory_manufacturer: null }],
              [],
            );
            for (const b of blockingFor(faze, zakazka, pocet, podpis, dvaDodavatele)) vsechny.add(b);
          }
        }
      }
    }
    expect(vsechny).toContain("Podpis zákazníka");
    for (const b of vsechny) {
      expect(BLOKACE_PATRI[blokaceKlic(b)], `blokace „${b}" nemá vlastníka`).toBeDefined();
    }
  });

  it("technik nevidí, co dělá kancelář", () => {
    const vse = ["Údaje zákazníka", "Cena práce", "Číslo faktury", "Termín dodání"];
    expect(blokaceProRoli(vse, "technik")).toEqual(["Údaje zákazníka", "Cena práce"]);
    expect(blokaceProRoli(vse, "kancelar")).toEqual(vse);
    // termín konkrétního dodavatele je pořád práce kanceláře
    expect(blokaceProRoli(["Termín dodání (Jack West)", "Podpis zákazníka"], "technik")).toEqual([
      "Podpis zákazníka",
    ]);
  });
});
