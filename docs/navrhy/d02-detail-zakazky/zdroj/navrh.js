/* D02 · klikatelný návrh detailu zakázky.
   Markup a třídy jsou stejné jako v appce (ValueRow, sheet, patka, tabulka);
   nové prvky mají prefix nv- a styly v zdroj/navrh.css. Data jsou smyšlená.
   Sestavuje nastroje/sestav.py (doplní IKONY a RAIL). */
(() => {
  "use strict";

  const IK = /*IKONY*/ {};
  const RAIL = /*RAIL*/ "";
  const DNES = "2026-12-08";
  const NB = " ";

  // --- drobnosti --------------------------------------------------------------
  const esc = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ico = (n, size = 18) =>
    IK[n].replace("<svg ", `<svg width="${size}" height="${size}" aria-hidden="true" `);
  const GLYF = {
    todo: '<circle cx="8" cy="8" r="4.4" fill="currentColor"/>',
    work: '<circle cx="8" cy="8" r="4.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 3.6a4.4 4.4 0 0 1 0 8.8z" fill="currentColor"/>',
    wait: '<circle cx="8" cy="8" r="4.4" fill="none" stroke="currentColor" stroke-width="1.5"/>',
    done: '<path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    dead: '<path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    idle: '<path d="M8 3.4L12.6 8 8 12.6 3.4 8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
  };
  const glyf = (t, size = 13) =>
    `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${GLYF[t]}</svg>`;
  const sklon = (n, jedna, dve, pet) => (n === 1 ? jedna : n >= 2 && n <= 4 ? dve : pet);

  /** „9. 12. 2026" — jeden tvar data v celé appce, nedělitelné mezery. */
  function datum(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return `${d}.${NB}${m}.${NB}${y}`;
  }
  /** „9. 12. 2026, 9:30" */
  const datumCas = (iso, cas) => datum(iso) + (cas ? `,${NB}${cas.replace(/^0/, "")}` : "");
  /** „30806.50" → „30 806,50 Kč" */
  function kc(v) {
    if (v === "" || v == null) return "";
    const [cele, des] = String(v).split(".");
    return cele.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (des ? "," + des : "") + NB + "Kč";
  }
  /** Vstup od člověka → jednotný tvar, nebo null (stejná pravidla jako castka() v appce). */
  function castka(text) {
    const s = text.replace(/\s|Kč/g, "").replace(",", ".");
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const [c, d] = s.split(".");
    return d ? `${Number(c)}.${d.padEnd(2, "0")}` : String(Number(c));
  }
  const plus = (iso, dni) => {
    const d = new Date(iso + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + dni);
    return d.toISOString().slice(0, 10);
  };

  // --- smyšlená data ----------------------------------------------------------
  const PRODUKT = {
    sel: { nazev: "Jack West · SEL 15 — rám do okna", typ: "Okenní síť", ik: "p-mesh" },
    esd: { nazev: "Jack West · ESD — horizontální 25 mm", typ: "Interiérová žaluzie", ik: "p-blinds" },
    pli: { nazev: "Jack West · Plissé klasik", typ: "Plissé", ik: "p-pleat" },
    vz: { nazev: "Venkovní žaluzie", typ: "Venkovní žaluzie", ik: "p-extBlinds" },
    scr: { nazev: "Screen", typ: "Screen", ik: "p-screen" },
  };
  let idPolozky = 0;
  const pol = (p, s, v, pozn = "") => ({ id: "p" + ++idPolozky, p, s, v, pozn, dodani: null });

  function bezna() {
    return {
      jmeno: "Ukázka Vesecká",
      telefon: "+420 700 100 201",
      email: "ukazka.vesecka@example.cz",
      adresa: "Smyšlená 12, 276 01 Mělník",
      fakturacni: "",
      ico: "",
      typ: "nova",
      zamereni: "2026-12-09",
      zamereniCas: "9:30",
      montaz: null,
      podepsano: null,
      technici: ["Jakub Svoboda"],
      cenaZak: "",
      cenaPrace: "2400",
      faktura: "",
      poznamka: "Zákaznice chce sítě i do střešního okna, změřit obě. Zvonek nefunguje, volat.",
      mistnosti: [
        { nazev: "Obývací pokoj", polozky: [pol("sel", 1180, 1420), pol("sel", 860, 1420), pol("esd", 1180, 1400)] },
        { nazev: "Ložnice", polozky: [pol("sel", 1000, 1250, "Kliku má vysoko"), pol("esd", 1000, 1230), pol("pli", 620, 1180)] },
        { nazev: "Kuchyně", polozky: [pol("sel", 940, 1420), pol("pli", 940, 1400)] },
      ],
    };
  }

  /** Nejhorší případ: dlouhé texty, chybí kontakt, dva technici, 40 položek v 6 místnostech. */
  function velka() {
    const plan = [
      ["Obývací pokoj s jídelnou", 8, ["sel", "sel", "esd", "vz"]],
      ["Kuchyně", 5, ["sel", "pli"]],
      ["Ložnice rodičů", 6, ["sel", "esd", "pli"]],
      ["Dětský pokoj v podkroví", 6, ["sel", "pli", "scr"]],
      ["Pracovna", 5, ["esd", "sel"]],
      ["Zimní zahrada", 10, ["scr", "vz", "sel"]],
    ];
    const pozn = { 3: "Rám je vyosený, měřeno ve třech bodech", 17: "Parapet přesahuje 40 mm", 33: "Jen z lešení" };
    let n = 0;
    return {
      jmeno: "Společenství vlastníků jednotek Na Vyhlídce 1284–1287",
      telefon: "",
      email: "",
      adresa: "Na Vyhlídce 1284/12, vchod C, 4. patro, 284 01 Kutná Hora-Žižkov",
      fakturacni: "Správa domů Vyhlídka, Průmyslová 2100/45a, 530 03 Pardubice",
      ico: "00000019 / CZ00000019",
      typ: "oprava",
      zamereni: "2026-12-09",
      zamereniCas: "9:30",
      montaz: null,
      podepsano: null,
      technici: ["Jakub Svoboda", "Darina Konderlová"],
      cenaZak: "",
      cenaPrace: "12600",
      faktura: "",
      poznamka:
        "Opravuje se po krupobití, pojišťovna chce fotku každé sítě před opravou i po ní. Zvonky ve vchodu C nefungují, den předem volat správci domu. Lešení stojí do konce ledna, potom už se k oknům zimní zahrady nedostaneme.",
      mistnosti: plan.map(([nazev, kolik, druhy]) => ({
        nazev,
        polozky: Array.from({ length: kolik }, (_, i) => {
          n++;
          return pol(druhy[i % druhy.length], 600 + ((n * 137) % 14) * 60, 1000 + ((n * 91) % 9) * 70, pozn[n] || "");
        }),
      })),
    };
  }

  const polozky = (o) => o.mistnosti.flatMap((m) => m.polozky);
  const DODANI_PODLE_PRODUKTU = { sel: "2026-12-18", esd: "2027-01-08", pli: "2027-01-15", vz: "2027-01-15", scr: "2027-01-22" };

  const FAZE = ["k_zamereni", "k_naceneni", "k_montazi", "k_fakturaci", "hotovo"];
  const FAZE_NAZEV = {
    k_zamereni: "K zaměření",
    k_naceneni: "K nacenění",
    k_montazi: "K montáži",
    k_fakturaci: "K fakturaci",
    hotovo: "Hotovo",
    zruseno: "Zrušeno",
  };
  const TON = {
    technik: { k_zamereni: "work", k_naceneni: "wait", k_montazi: "todo", k_fakturaci: "done", hotovo: "done", zruseno: "dead" },
    kancelar: { k_zamereni: "wait", k_naceneni: "todo", k_montazi: "wait", k_fakturaci: "todo", hotovo: "done", zruseno: "dead" },
  };
  const VARIANTY = {
    k_zamereni: [
      ["zamereno", "Zaměřeno"],
      ["pred", "Před zaměřením"],
      ["kancelar", "Měří kancelář"],
      ["bezTechnika", "Bez technika"],
    ],
    k_naceneni: [
      ["prazdne", "Nic nezadáno"],
      ["spolecny", "Společný termín"],
      ["rozpracovano", "Po položkách, rozpracováno"],
      ["vyplneno", "Po položkách, vyplněno"],
    ],
    k_montazi: [
      ["bez", "Bez termínu montáže"],
      ["s", "S termínem"],
      ["posun", "Dodání se posunulo"],
      ["dnes", "Den montáže"],
    ],
    k_fakturaci: [],
    hotovo: [],
    zruseno: [],
  };
  const DIVAK = {
    "kancelar-pc": { role: "kancelar", jmeno: "Marek Konderla", zar: "pc", popis: "Kancelář · PC" },
    "kancelar-tel": { role: "kancelar", jmeno: "Marek Konderla", zar: "tel", popis: "Kancelář · telefon" },
    "technik-tel": { role: "technik", jmeno: "Jakub Svoboda", zar: "tel", popis: "Technik · telefon" },
  };
  const SIRKY = { pc: [1024, 1280, 1440, 1920], tel: [320, 360, 390, 430] };
  /** Zakázku, kde technik není přidělený, technik vůbec nevidí. */
  const JEN_KANCELAR = new Set(["kancelar", "bezTechnika"]);
  const variantyPro = (faze, d) => VARIANTY[faze].filter(([v]) => d.role !== "technik" || !JEN_KANCELAR.has(v));

  /** Zakázka v dané fázi a variantě. */
  function zakazka(faze, varianta, nejhorsi) {
    idPolozky = 0;
    const o = nejhorsi ? velka() : bezna();
    o.faze = faze;
    const vse = polozky(o);
    const spolecne = () => vse.forEach((i) => (i.dodani = "2026-12-18"));
    const poPolozkach = (uplne) =>
      vse.forEach((i) => {
        const pozde = ["pli", "scr"].includes(i.p);
        i.dodani = pozde && !uplne ? null : DODANI_PODLE_PRODUKTU[i.p];
      });
    const cena = nejhorsi ? "30806.50" : "28450";

    if (faze === "k_zamereni") {
      if (varianta === "pred") {
        o.mistnosti = [];
        o.cenaPrace = "";
        o.email = "";
      }
      if (varianta === "kancelar") o.technici = ["Marek Konderla"];
      // Čerstvě založená zakázka: kancelář ještě nikoho nepřidělila.
      if (varianta === "bezTechnika") {
        o.technici = [];
        o.mistnosti = [];
        o.cenaPrace = "";
        o.zamereni = null;
        o.zamereniCas = "";
      }
    }
    if (faze === "k_naceneni" || faze === "zruseno") {
      if (varianta !== "prazdne" && faze !== "zruseno") o.cenaZak = cena;
      if (varianta === "spolecny") spolecne();
      if (varianta === "rozpracovano") poPolozkach(false);
      if (varianta === "vyplneno") poPolozkach(true);
    }
    if (["k_montazi", "k_fakturaci", "hotovo"].includes(faze)) {
      o.cenaZak = cena;
      if (varianta === "posun" || nejhorsi) poPolozkach(true);
      else spolecne();
      if (faze !== "k_montazi" || varianta !== "bez") o.montaz = "2027-01-12";
      if (varianta === "posun" || (nejhorsi && faze === "k_montazi" && varianta === "s")) o.montaz = "2027-01-12";
      if (faze !== "k_montazi") {
        o.montaz = nejhorsi ? "2027-01-26" : "2027-01-12";
        o.podepsano = o.montaz;
      }
      if (faze === "hotovo") o.faktura = "FV-2027-0012";
      // Den montáže: zboží je doma, chybí už jen podpis zákazníka.
      if (faze === "k_montazi" && varianta === "dnes") {
        o.montaz = DNES;
        polozky(o).forEach((i) => (i.dodani = "2026-12-04"));
      }
    }
    if (faze === "zruseno") {
      o.zrusenoV = "k_naceneni";
      o.zrusil = "Marek Konderla";
      o.zrusenoKdy = "2026-12-16";
      o.duvod = "Zákazník si to rozmyslel, cena je na něj vysoká.";
    }
    return o;
  }

  // --- stav návrhu ------------------------------------------------------------
  const S = {
    kdo: "kancelar-pc",
    faze: "k_naceneni",
    varianta: "prazdne",
    sirka: 1440,
    nejhorsi: false,
    cela: false,
    zoom: false,
    o: null,
    vyber: new Set(),
    edit: null,
    sheet: null,
    mazu: false,
    melChybet: false,
    toast: "",
  };
  const divak = () => DIVAK[S.kdo];
  const prideleny = (o, d) => o.technici.includes(d.jmeno);
  /** Čeká zakázka na toho, kdo se dívá? Jen tehdy je hlavní tlačítko zelené. */
  function cekaNaDivaka(o, d) {
    // Bez technika čeká zakázka na kancelář: musí někoho přidělit.
    if (o.faze === "k_zamereni" && !o.technici.length) return d.role === "kancelar";
    if (o.faze === "k_zamereni" || o.faze === "k_montazi") return d.role === "technik" || prideleny(o, d);
    if (o.faze === "k_naceneni" || o.faze === "k_fakturaci") return d.role === "kancelar";
    return false;
  }

  function dodaniSouhrn(o) {
    const vse = polozky(o);
    const zadane = vse.map((i) => i.dodani).filter(Boolean);
    const ruzne = [...new Set(zadane)].sort();
    return { pocet: vse.length, chybi: vse.length - zadane.length, ruzne, od: ruzne[0], do: ruzne[ruzne.length - 1] };
  }

  /** Co brání posunu. V appce to počítá server (blockingFor), tady stejná pravidla.
   *  Čip říká, co chybí, stejnými slovy jako řádek, kam vede. */
  function blokace(o, d) {
    const b = [];
    if (o.faze === "k_zamereni") {
      if (!o.technici.length) b.push({ k: "technik", t: "Technik", kancelar: true });
      if (!o.jmeno || !o.telefon || !o.email || !o.adresa) b.push({ k: "zakaznik", t: "Údaje zákazníka" });
      if (!polozky(o).length) b.push({ k: "polozka", t: "Položka" });
      if (!(Number(o.cenaPrace) > 0)) b.push({ k: "cenaPrace", t: "Cena práce" });
    }
    if (o.faze === "k_naceneni") {
      if (o.cenaZak === "") b.push({ k: "cenaZak", t: "Cena zakázky", kancelar: true });
      const s = dodaniSouhrn(o);
      if (s.chybi)
        b.push({
          k: "dodani",
          t: s.chybi === s.pocet ? "Termín dodání" : `Termín dodání u${NB}${s.chybi}${NB}${sklon(s.chybi, "položky", "položek", "položek")}`,
          kancelar: true,
        });
      if (!o.technici.length) b.push({ k: "technik", t: "Technik", kancelar: true });
    }
    if (o.faze === "k_montazi") {
      if (!o.montaz) b.push({ k: "montaz", t: "Termín montáže" });
      else if (!o.podepsano && o.montaz <= DNES) b.push({ k: "podpis", t: "Podpis zákazníka" });
    }
    if (o.faze === "k_fakturaci" && !o.faktura) b.push({ k: "faktura", t: "Číslo faktury", kancelar: true });
    // Technik vidí jen to, co může sám doplnit.
    return d.role === "kancelar" ? b : b.filter((x) => !x.kancelar);
  }

  /** Dodání, které vyjde až po montáži. */
  function dodaniPoMontazi(o) {
    if (o.faze !== "k_montazi" || !o.montaz) return null;
    const s = dodaniSouhrn(o);
    return s.do && s.do > o.montaz ? s.do : null;
  }

  // --- upozornění -------------------------------------------------------------
  function hlasky(o, d) {
    const h = [];
    if (o.faze === "zruseno") {
      h.push({
        druh: "zruseno",
        glyf: "dead",
        html: `<span>Zrušil ${esc(o.zrusil)} ${datum(o.zrusenoKdy)}. Důvod: ${esc(o.duvod)}</span>`,
      });
      return h;
    }
    const b = blokace(o, d);
    if (b.length) {
      h.push({
        druh: "chybi",
        glyf: "todo",
        html: `<span>Chybí:</span>${b
          .map((x) => `<button type="button" class="blocking-go" data-a="chip" data-k="${x.k}">${x.t}</button>`)
          .join("")}`,
      });
    } else if (S.melChybet) {
      // Kdo doplnil poslední údaj, tomu řádek nezmizí: obsah pod ním neposkočí.
      h.push({ druh: "klid", glyf: "done", html: "<span>Nic nechybí.</span>" });
    }
    const pozde = dodaniPoMontazi(o);
    if (pozde) {
      h.push({
        druh: "chybi",
        glyf: "todo",
        html: `<span>Dodání je až po montáži.</span><button type="button" class="blocking-go" data-a="chip" data-k="montaz">Termín montáže</button>`,
      });
    }
    const technikuv = o.faze === "k_zamereni" || o.faze === "k_montazi";
    if (technikuv && d.role === "kancelar" && o.technici.length && !prideleny(o, d)) {
      h.push({ druh: "klid", glyf: "wait", html: "<span>Čeká na technika.</span>" });
      h.push({ druh: "klid", glyf: "idle", html: "<span>Nejsi technik této zakázky.</span>" });
    }
    if (o.faze === "k_naceneni" && d.role === "technik") h.push({ druh: "klid", glyf: "wait", html: "<span>Čeká na kancelář.</span>" });
    return h;
  }

  function hlaskyHtml(o, d) {
    const h = hlasky(o, d);
    if (!h.length) return "";
    return `<div class="nv-hlasky" role="status">${h
      .map((x) => `<div class="nv-hlaska nv-hlaska-${x.druh}">${glyf(x.glyf, 14)}<span class="nv-hlaska-telo">${x.html}</span></div>`)
      .join("")}</div>`;
  }

  // --- hlavní krok (patka na telefonu, lišta na PC) ---------------------------
  /** Tlačítko vždy říká další krok. Když něco chybí, vede tam. */
  function krok(o, d) {
    const b = blokace(o, d).map((x) => x.k);
    const kanc = d.role === "kancelar";
    const f = o.faze;
    if (f === "k_zamereni") {
      if (b.includes("technik")) return { t: "Přidělit technika", a: "chip", k: "technik" };
      if (b.includes("polozka")) return { t: "Přidat první položku", a: "chip", k: "polozka" };
      if (b.includes("zakaznik")) return { t: "Doplnit údaje zákazníka", a: "chip", k: "zakaznik" };
      if (b.includes("cenaPrace")) return { t: "Doplnit cenu práce", a: "chip", k: "cenaPrace" };
      return { t: "Odeslat k nacenění", a: "posun", k: "k_naceneni" };
    }
    if (f === "k_naceneni" && kanc) {
      if (b.includes("cenaZak")) return { t: "Doplnit cenu zakázky", a: "chip", k: "cenaZak" };
      if (b.includes("dodani")) return { t: "Zadat termín dodání", a: "chip", k: "dodani" };
      if (b.includes("technik")) return { t: "Přidělit technika", a: "chip", k: "technik" };
      return { t: "Objednáno", a: "posun", k: "k_montazi" };
    }
    if (f === "k_montazi") {
      if (!o.montaz) return { t: "Zadat termín montáže", a: "chip", k: "montaz" };
      // Podpis se sbírá na montáži. Do termínu jde podepsat, ale tlačítko netlačí.
      return { t: "Podepsat", a: "posun", k: "k_fakturaci", system: true, brzy: o.montaz > DNES };
    }
    if (f === "k_fakturaci" && kanc) {
      if (b.includes("faktura")) return { t: "Doplnit číslo faktury", a: "chip", k: "faktura" };
      return { t: "Hotovo", a: "posun", k: "hotovo" };
    }
    return null;
  }

  function tlacitka(o, d) {
    const kanc = d.role === "kancelar";
    const tel = d.zar === "tel";
    const out = [];
    const k = krok(o, d);
    if (k) {
      const styl = !cekaNaDivaka(o, d) || k.brzy ? "btn-secondary" : k.system ? "btn-system" : "btn-primary";
      if (tel && o.faze === "k_zamereni" && polozky(o).length)
        out.push(`<button type="button" class="btn btn-secondary btn-narrow" data-a="polozka-nova">＋ Položka</button>`);
      out.push(`<button type="button" class="btn ${styl}" data-a="${k.a}" data-k="${k.k}">${k.t}</button>`);
    }
    if (kanc && (o.faze === "k_fakturaci" || o.faze === "hotovo"))
      out.push(
        `<button type="button" class="btn btn-secondary${tel && o.faze === "k_fakturaci" ? " btn-narrow" : ""}" data-a="list">${
          tel && o.faze === "k_fakturaci" ? "Montážní list" : "Stáhnout montážní list"
        }</button>`,
      );
    if (kanc && o.faze === "zruseno") out.push(`<button type="button" class="btn btn-secondary" data-a="obnovit">Obnovit zakázku</button>`);
    // Na telefonu je hlavní krok vpravo u palce, vedlejší vlevo.
    return tel && out.length === 2 && out[0].includes("btn-primary") ? out.reverse() : out;
  }

  // --- řádek s hodnotou -------------------------------------------------------
  const SLOT = '<span class="icon-slot"></span>';
  const ib = (ikona, popis, data = "", extra = "") =>
    `<button type="button" class="icon-btn ${extra}" title="${popis}" aria-label="${popis}" ${data}>${ico(ikona)}</button>`;
  const prazdne = () => '<span class="muted">—</span>';
  const chybi = (t = "nezadáno") => `<span class="nv-chybi">${t}</span>`;
  const nb = (t) => `<span class="nv-nb">${t}</span>`;

  /** r = { k, label, html, akce:[…], edit, raw, dlouhy, mode } */
  function radek(karta, r, sloty) {
    const klic = `${karta}:${r.k}`;
    if (S.edit === klic) {
      const pole =
        r.edit === "textarea"
          ? `<textarea id="nv-pole" class="value-row-input nv-textarea" rows="3" data-klic="${klic}">${esc(r.raw || "")}</textarea>`
          : `<input id="nv-pole" class="value-row-input" data-klic="${klic}" value="${esc(r.raw || "")}" type="${r.mode === "tel" ? "tel" : r.mode === "email" ? "email" : "text"}" inputmode="${r.mode || "text"}" autocomplete="off">`;
      return `<div class="value-row value-row-editing${r.dlouhy ? " nv-radek-dlouhy" : ""}" data-row="${klic}"><label class="value-row-label" for="nv-pole">${r.label}</label><span class="value-row-value">${pole}</span><span class="value-row-actions">${SLOT.repeat(
        sloty - 1,
      )}${ib("hotovo", "Uložit", 'data-a="ulozit"', "icon-btn-done")}</span></div>`;
    }
    // Akce se řadí od pravého kraje: tužka je vždy poslední. Když řádek upravit
    // nejde, je u kraje jeho jediná akce. Prázdné sloty jsou jen vlevo.
    const akce = r.akce.filter((a) => a !== SLOT);
    if (r.edit) akce.push(ib("tuzka", `Upravit ${r.label.toLowerCase()}`, `data-a="edit" data-klic="${klic}"`, "value-row-edit"));
    while (akce.length < sloty) akce.unshift(SLOT);
    return `<div class="value-row${r.dlouhy ? " nv-radek-dlouhy" : ""}" data-row="${klic}"><span class="value-row-label">${r.label}</span><span class="value-row-value"><span>${r.html}</span></span><span class="value-row-actions">${akce.join("")}</span></div>`;
  }

  function radkyZakazky(o, d) {
    const kanc = d.role === "kancelar";
    const f = o.faze;
    const zive = f !== "hotovo" && f !== "zruseno";
    // „Přidat do kalendáře" jen u termínu, který teprve přijde.
    const kal = (popis, kdy) => (f === kdy ? ib("kalendar", `Přidat ${popis} do kalendáře`, 'data-a="kal"') : SLOT);
    const s = dodaniSouhrn(o);
    const r = [];

    r.push({
      k: "zamereni",
      label: "Zaměření",
      html: o.zamereni ? nb(datumCas(o.zamereni, o.zamereniCas)) : prazdne(),
      akce: [o.zamereni ? kal("zaměření", "k_zamereni") : SLOT],
      edit: f === "k_zamereni" ? "datum" : null,
    });

    // Oranžové „nezadáno" vidí jen ten, kdo termín doplňuje. Technik má „—".
    let dod;
    if (!s.pocet) dod = prazdne();
    else if (!s.chybi) dod = s.ruzne.length === 1 ? nb(datum(s.od)) : `${nb(datum(s.od))} – ${nb(datum(s.do))}`;
    else if (f !== "k_naceneni" || !kanc) dod = prazdne();
    else if (!s.ruzne.length) dod = chybi();
    else dod = chybi(`u${NB}${s.chybi}${NB}${sklon(s.chybi, "položky", "položek", "položek")} nezadáno`);
    r.push({
      k: "dodani",
      label: "Termín dodání",
      html: dod,
      akce: [SLOT],
      edit: kanc && s.pocet && (f === "k_naceneni" || f === "k_montazi") ? "datum" : null,
    });

    r.push({
      k: "montaz",
      label: "Termín montáže",
      html: o.montaz ? nb(datum(o.montaz)) : f === "k_montazi" ? chybi() : prazdne(),
      akce: [o.montaz ? kal("montáž", "k_montazi") : SLOT],
      edit: f === "k_montazi" ? "datum" : null,
    });
    if (o.podepsano) r.push({ k: "podepsano", label: "Podepsáno", html: nb(datum(o.podepsano)), akce: [SLOT], edit: null });

    r.push({
      k: "technik",
      label: "Technik",
      html: o.technici.length ? esc(o.technici.join(", ")) : f === "k_zamereni" || f === "k_naceneni" ? chybi("nepřidělen") : prazdne(),
      akce: [SLOT],
      edit: kanc && zive ? "technici" : null,
    });

    // Cenu zakázky server technikovi vůbec neposílá — řádek pro něj neexistuje.
    if (kanc)
      r.push({
        k: "cenaZak",
        label: "Cena zakázky",
        html: o.cenaZak !== "" ? nb(kc(o.cenaZak)) : f === "k_naceneni" ? chybi() : prazdne(),
        raw: o.cenaZak.replace(".", ","),
        akce: [SLOT],
        edit: zive ? "castka" : null,
        mode: "decimal",
      });
    r.push({
      k: "cenaPrace",
      label: "Cena práce",
      html: o.cenaPrace !== "" ? nb(kc(o.cenaPrace)) : f === "k_zamereni" ? chybi() : prazdne(),
      raw: o.cenaPrace.replace(".", ","),
      akce: [SLOT],
      edit: (kanc && zive) || f === "k_zamereni" ? "castka" : null,
      mode: "decimal",
    });
    r.push({
      k: "typ",
      label: "Typ",
      html: o.typ === "oprava" ? '<span class="badge badge-oprava">Oprava</span>' : "Nová",
      akce: [SLOT],
      edit: zive ? "typ" : null,
    });
    if (kanc && (f === "k_fakturaci" || f === "hotovo"))
      r.push({
        k: "faktura",
        label: "Číslo faktury",
        html: o.faktura ? esc(o.faktura) : chybi(),
        raw: o.faktura,
        akce: [SLOT],
        edit: f === "k_fakturaci" ? "text" : null,
      });
    r.push({
      k: "poznamka",
      label: "Poznámka",
      html: o.poznamka ? esc(o.poznamka) : prazdne(),
      raw: o.poznamka,
      akce: [SLOT],
      edit: zive ? "textarea" : null,
      dlouhy: true,
    });
    return r;
  }

  function radkyZakaznika(o, d) {
    const blokuje = o.faze === "k_zamereni";
    const hodnota = (v) => (v ? esc(v) : blokuje ? chybi() : prazdne());
    // Kopírování je jen od 560 px. Na telefonu by třetí slot ubral hodnotě 44 px
    // a e-mail s adresou by se lámaly; text tam jde zkopírovat podržením prstu.
    const kopie = (v, co) => (v && d.zar === "pc" ? ib("kopie", `Zkopírovat ${co}`, 'data-a="kopie"') : SLOT);
    return [
      { k: "jmeno", label: "Jméno", html: hodnota(o.jmeno), raw: o.jmeno, akce: [SLOT, kopie(o.jmeno, "jméno")], edit: "text" },
      {
        k: "telefon",
        label: "Telefon",
        html: o.telefon ? nb(esc(o.telefon)) : hodnota(""),
        raw: o.telefon,
        akce: [o.telefon ? ib("volat", "Zavolat", 'data-a="ukazka"') : SLOT, kopie(o.telefon, "telefon")],
        edit: "text",
        mode: "tel",
      },
      {
        k: "email",
        label: "E-mail",
        // Dlouhý e-mail se zlomí za zavináčem, ne uprostřed slova.
        html: o.email ? esc(o.email).replace("@", "@<wbr>") : hodnota(""),
        raw: o.email,
        akce: [o.email ? ib("obalka", "Napsat e-mail", 'data-a="ukazka"') : SLOT, kopie(o.email, "e-mail")],
        edit: "text",
        mode: "email",
      },
      {
        k: "adresa",
        label: "Adresa montáže",
        html: hodnota(o.adresa),
        raw: o.adresa,
        akce: [o.adresa ? ib("mapa", "Zobrazit v mapách", 'data-a="ukazka"') : SLOT, kopie(o.adresa, "adresu")],
        edit: "text",
      },
      {
        k: "fakturacni",
        label: "Fakturační adresa",
        html: o.fakturacni ? esc(o.fakturacni) : '<span class="muted">stejná jako montážní</span>',
        raw: o.fakturacni,
        akce: o.fakturacni ? [ib("mapa", "Zobrazit v mapách", 'data-a="ukazka"'), kopie(o.fakturacni, "adresu")] : [SLOT, SLOT],
        edit: "text",
      },
      { k: "ico", label: "IČO / DIČ", html: o.ico ? nb(esc(o.ico)) : prazdne(), raw: o.ico, akce: [SLOT, kopie(o.ico, "IČO")], edit: "text" },
    ];
  }

  const kartaZakazka = (o, d) =>
    `<section class="card card-pad" data-karta="zakazka"><h2 class="card-section-title card-section-title-inline">Zakázka</h2><div class="value-rows value-rows-2">${radkyZakazky(o, d)
      .map((r) => radek("zakazka", r, 2))
      .join("")}</div></section>`;
  const kartaZakaznik = (o, d) =>
    `<section class="card card-pad" data-karta="zakaznik"><h2 class="card-section-title card-section-title-inline">Zákazník</h2><div class="value-rows${
      d.zar === "tel" ? " value-rows-2" : ""
    }">${radkyZakaznika(o, d)
      .map((r) => radek("zakaznik", r, d.zar === "tel" ? 2 : 3))
      .join("")}</div></section>`;

  // --- fotky, zrušení (beze změny proti appce) ---------------------------------
  const fotky = () =>
    `<section><h2 class="card-section-title">Fotky</h2><div class="card card-pad galerie"><div><span class="field-label">Od zákazníka</span><div class="photo-grid" style="margin-top:8px"><button type="button" class="photo-add" data-a="ukazka"><span aria-hidden="true" style="font-size:20px">＋</span>Přidat</button></div></div><p class="muted t-body-s" style="margin:0">Zatím žádné fotky.</p></div></section>`;

  // Důvod se píše v sheetu: nic ho nepřekryje a stránka pod ním neposkočí.
  const zruseni = () => `<button type="button" class="btn btn-ghost order-delete" data-a="zrusit">Zrušit zakázku</button>`;
  function smeZrusit(o, d) {
    if (d.role === "kancelar") return o.faze !== "hotovo" && o.faze !== "zruseno";
    return o.faze === "k_zamereni" || o.faze === "k_naceneni";
  }

  // --- PC ---------------------------------------------------------------------
  function osa(o) {
    const zrus = o.faze === "zruseno";
    const kde = FAZE.indexOf(zrus ? o.zrusenoV : o.faze);
    return `<div class="nv-osa" aria-label="Stav zakázky">${FAZE.map((f, i) => {
      const cara = i ? `<span class="nv-osa-cara${i <= kde ? " nv-osa-cara-hotova" : ""}"></span>` : "";
      if (zrus && i === kde)
        return `${cara}<div class="step step-zruseno" aria-current="step"><span class="step-mark" aria-hidden="true">✕</span>Zrušeno</div>`;
      const hotovo = i < kde || o.faze === "hotovo";
      const cls = hotovo ? "step-done" : i === kde ? "step-active" : "step-locked";
      return `${cara}<div class="step ${cls}"${i === kde ? ' aria-current="step"' : ""}><span class="step-mark" aria-hidden="true">${hotovo ? "✓" : i === kde ? i + 1 : "○"}</span>${FAZE_NAZEV[f]}</div>`;
    }).join("")}</div>`;
  }

  function tabulka(o, d) {
    const f = o.faze;
    const vse = polozky(o);
    const terminy = f === "k_naceneni" || f === "k_montazi";
    const sloupcu = 3 + (terminy ? 1 : 0);
    const cb = (data, on, popis) =>
      `<label><input type="checkbox" ${data} ${on ? "checked" : ""} aria-label="${popis}"></label>`;
    const hlava = `<div class="section-head"><h2 class="card-section-title">Položky${vse.length ? `<span class="nv-pocet">${vse.length}</span>` : ""}</h2><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">${
      terminy && vse.length ? `<button type="button" class="btn btn-secondary" data-a="podklady">Podklady pro dodavatele</button>` : ""
    }${f === "k_zamereni" ? `<button type="button" class="btn btn-secondary" data-a="polozka-nova">＋ Přidat položku</button>` : ""}</div></div>`;
    if (!vse.length)
      return `<section>${hlava}<p class="muted t-body-s">Zatím žádné položky.</p></section>`;
    const radky = o.mistnosti
      .map((m, mi) => {
        const cela = m.polozky.every((i) => S.vyber.has(i.id));
        const hlav = `<tr class="nv-mistnost">${terminy ? `<td class="nv-cb">${cb(`data-a="cb-mistnost" data-m="${mi}"`, cela, `Vybrat místnost ${esc(m.nazev)}`)}</td>` : ""}<td colspan="${sloupcu}">${esc(m.nazev)}</td></tr>`;
        return (
          hlav +
          m.polozky
            .map((i) => {
              const on = S.vyber.has(i.id);
              return `<tr class="row-link${on ? " nv-vybrano" : ""}" aria-expanded="false">${
                terminy ? `<td class="nv-cb">${cb(`data-a="cb" data-id="${i.id}"`, on, "Vybrat položku")}</td>` : ""
              }<td class="cell-strong nv-produkt"><span class="polozka-caret" aria-hidden="true">▸</span>${PRODUKT[i.p].nazev}</td><td class="num nv-c-rozmery">${i.s}${NB}×${NB}${i.v}</td>${
                terminy ? `<td class="nv-datum">${i.dodani ? datum(i.dodani) : f === "k_naceneni" ? chybi() : "—"}</td>` : ""
              }<td class="cell-muted">${i.pozn ? esc(i.pozn) : "—"}</td></tr>`;
            })
            .join("")
        );
      })
      .join("");
    const vsechny = vse.length && vse.every((i) => S.vyber.has(i.id));
    return `<section id="nv-polozky">${hlava}<div class="table-wrap"><table class="table nv-tab"><thead><tr>${
      terminy ? `<th class="nv-cb">${cb('data-a="cb-vse"', vsechny, "Vybrat všechny položky")}</th>` : ""
    }<th>Produkt</th><th class="num nv-c-rozmery">Rozměry</th>${
      terminy
        ? `<th class="nv-datum"><span class="nv-th-akce">Dodání${ib("tuzka", "Zadat termín dodání všem položkám", 'data-a="edit" data-klic="zakazka:dodani"', "value-row-edit")}</span></th>`
        : ""
    }<th>Poznámka</th></tr></thead><tbody>${radky}</tbody></table></div></section>`;
  }

  function lista(o, d) {
    if (S.vyber.size) {
      const n = S.vyber.size;
      // Zelené jen tehdy, když zakázka čeká na toho, kdo se dívá (K nacenění).
      return `<div class="nv-akce"><button type="button" class="btn ${cekaNaDivaka(o, d) ? "btn-primary" : "btn-secondary"}" data-a="vyber-termin">Zadat termín dodání</button><button type="button" class="btn btn-ghost" data-a="vyber-zrusit">Zrušit výběr</button><span class="nv-akce-text">Vybráno ${n} z${NB}${polozky(o).length}</span></div>`;
    }
    const t = tlacitka(o, d);
    return t.length ? `<div class="nv-akce">${t.join("")}</div>` : "";
  }

  function pc(o, d) {
    const servis = [];
    if (smeZrusit(o, d)) servis.push(zruseni());
    // Smazání je vzácné a nevratné: šedé, stranou od Zrušit, s potvrzením.
    servis.push(
      `<button type="button" class="btn ${S.mazu ? "btn-danger" : "btn-ghost nv-smazat"}" data-a="smazat">${S.mazu ? "Opravdu nenávratně smazat?" : "Smazat…"}</button>`,
    );
    return `<div class="office">${RAIL}<div class="office-main"><header class="office-head"><div class="office-head-titles"><h1 class="office-title">${esc(
      o.jmeno,
    )}</h1><p class="office-subtitle">${esc(o.adresa)}</p></div><button type="button" class="bell" aria-label="Zprávy">${ico("zvonek", 21)}</button><button type="button" class="btn btn-secondary" data-a="ukazka">← Zpět na seznam</button></header><div class="office-body">${hlaskyHtml(
      o,
      d,
    )}${osa(o)}<div class="nv-dve">${kartaZakazka(o, d)}${kartaZakaznik(o, d)}</div>${tabulka(o, d)}${fotky()}<div class="nv-servis">${servis.join(
      "",
    )}</div></div>${lista(o, d)}</div></div>`;
  }

  // --- telefon ----------------------------------------------------------------
  function mistnosti(o, d) {
    const f = o.faze;
    const s = dodaniSouhrn(o);
    const castecne = s.chybi > 0 && s.chybi < s.pocet;
    const ruzne = s.ruzne.length > 1 || castecne;
    const doplnuje = d.role === "kancelar" && f === "k_naceneni";
    const karty = o.mistnosti
      .map(
        (m) =>
          `<div class="card"><div class="card-pad" style="padding-bottom:6px"><span class="queue-title">${esc(m.nazev)}</span></div><div style="padding:0 6px 6px">${m.polozky
            .map((i) => {
              const sub = `${i.s}${NB}×${NB}${i.v}${NB}mm${i.pozn ? " · " + esc(i.pozn) : ""}${
                ruzne && i.dodani ? ` · dodání ${datum(i.dodani)}` : castecne && doplnuje ? ` · <span class="nv-chybi">dodání nezadáno</span>` : ""
              }`;
              return `<div class="item-row"><a class="card-link" style="border-radius:var(--radius)" data-a="ukazka"><span style="flex:none;color:var(--c-text-muted)">${ico(
                PRODUKT[i.p].ik,
                24,
              )}</span><span class="card-main"><span class="card-title" style="font-size:15px">${PRODUKT[i.p].nazev}</span><span class="card-sub">${sub}</span></span><span class="card-chevron" aria-hidden="true">›</span></a>${
                f === "k_zamereni" ? ib("kopie", "Duplikovat položku", 'data-a="ukazka"', "item-dup") : ""
              }</div>`;
            })
            .join("")}</div>${
            f === "k_zamereni" ? `<a class="disclosure" style="color:var(--c-green-deep)" data-a="polozka-nova">＋ Položka do místnosti</a>` : ""
          }</div>`,
      )
      .join("");
    return `<section><h2 class="card-section-title">Místnosti</h2><div style="display:grid;gap:12px">${karty}${
      o.mistnosti.length ? "" : `<p class="muted t-body-s">Zatím žádné položky.</p>`
    }${f === "k_zamereni" ? `<a class="btn btn-secondary" data-a="polozka-nova">＋ Nová místnost / položka</a>` : ""}</div></section>`;
  }

  function tel(o, d) {
    const ton = d.role === "kancelar" && o.faze === "k_zamereni" && !o.technici.length ? "todo" : TON[d.role][o.faze];
    const nazev = d.role === "technik" && o.faze === "k_fakturaci" ? "Hotovo" : FAZE_NAZEV[o.faze];
    const t = tlacitka(o, d);
    return `<div class="tech"><div class="tech-bar"><a class="back-btn" data-a="ukazka">← Zakázky</a><span class="badge tone-${ton}">${glyf(ton)}${nazev}</span></div><div class="tech-body${
      t.length ? " tech-body-footer" : ""
    }"><div><h1 class="t-title" style="margin:4px 0 2px">${esc(o.jmeno)}</h1><p class="muted t-body-s" style="margin:0">${esc(o.adresa)}</p></div>${hlaskyHtml(o, d)}${kartaZakaznik(o, d)}${kartaZakazka(o, d)}${mistnosti(o, d)}${fotky()}${smeZrusit(o, d) ? zruseni() : ""}</div>${t.length ? `<div class="tech-footer">${t.join("")}</div>` : ""}</div>`;
  }

  // --- sheety (stejné komponenty jako v appce) --------------------------------
  const MESICE = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
  function sheetDatum(o, d) {
    const sh = S.sheet;
    const [y, m] = sh.mesic.split("-").map(Number);
    const prvni = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const dni = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let grid = ["po", "út", "st", "čt", "pá", "so", "ne"].map((x) => `<span class="calendar-dow">${x}</span>`).join("") + "<span></span>".repeat(prvni);
    for (let i = 1; i <= dni; i++) {
      const iso = `${y}-${String(m).padStart(2, "0")}-${String(i).padStart(2, "0")}`;
      const cls = ["calendar-day", iso === DNES ? "calendar-day-today" : "", iso === sh.den ? "calendar-day-selected" : ""].join(" ");
      grid += `<button type="button" class="${cls}" ${iso < DNES ? "disabled" : ""} aria-pressed="${iso === sh.den}" data-a="den" data-iso="${iso}">${i}</button>`;
    }
    const n = polozky(o).length;
    const s = dodaniSouhrn(o);
    let titul = { zamereni: "Termín zaměření", montaz: "Termín montáže", dodani: "Termín dodání" }[sh.cil];
    let pozn = "";
    if (sh.cil === "dodani" && n > 1) {
      pozn = `Platí pro ${sklon(n, "", "všechny", "všech")} ${n}${NB}${sklon(n, "položku", "položky", "položek")}.`;
      if (s.ruzne.length > 1) pozn += ` Přepíše ${s.ruzne.length} různé termíny.`;
      else if (d.zar === "pc") pozn += " Různé termíny nastavíš zaškrtnutím v Položkách.";
    }
    if (sh.cil === "vyber") {
      const v = S.vyber.size;
      titul = `Termín dodání pro ${v}${NB}${sklon(v, "položku", "položky", "položek")}`;
    }
    const cas =
      sh.cil === "zamereni"
        ? `<div class="time-block"><span class="field-label">Čas (nepovinný)</span><div class="chips">${["8:00", "9:00", "10:00", "12:00", "14:00", "16:00"]
            .map((c) => `<button type="button" class="chip ${sh.cas === c ? "chip-active" : ""}" data-a="cas" data-cas="${c}">${c}</button>`)
            .join("")}</div><input type="time" class="time-exact" id="nv-cas" value="${sh.cas ? sh.cas.padStart(5, "0") : ""}" aria-label="Přesný čas"></div>`
        : "";
    return `<div class="sheet-backdrop" data-a="sheet-zavrit"><div class="sheet sheet-date" role="dialog" aria-modal="true" aria-label="${titul}"><div class="sheet-head"><span class="sheet-title">${titul}</span><button type="button" class="sheet-close" aria-label="Zavřít" data-a="sheet-zavrit">✕</button></div><div class="sheet-scroll">${
      pozn ? `<p class="nv-sheet-pozn">${pozn}</p>` : ""
    }<div class="chips">${(sh.cil === "dodani" || sh.cil === "vyber"
      ? [
          ["Za 2 týdny", 14],
          ["Za 4 týdny", 28],
          ["Za 6 týdnů", 42],
        ]
      : [
          ["Dnes", 0],
          ["Zítra", 1],
          ["Za týden", 7],
        ]
    )
      .map(([t, dni]) => `<button type="button" class="chip ${sh.den === plus(DNES, dni) ? "chip-active" : ""}" data-a="den" data-iso="${plus(DNES, dni)}">${t}</button>`)
      .join("")}</div><div class="calendar-body"><div class="calendar-head"><button type="button" class="calendar-nav" aria-label="Předchozí měsíc" data-a="mesic" data-o="-1" ${
      sh.mesic <= DNES.slice(0, 7) ? "disabled" : ""
    }>‹</button><span class="calendar-month">${MESICE[m - 1]} ${y}</span><button type="button" class="calendar-nav" aria-label="Další měsíc" data-a="mesic" data-o="1">›</button></div><div class="calendar-grid">${grid}</div></div>${cas}</div><div class="sheet-foot"><p class="sheet-picked">${
      sh.den ? datumCas(sh.den, sh.cil === "zamereni" ? sh.cas : "") : "Vyber den"
    }</p><button type="button" class="btn btn-primary btn-block" data-a="sheet-ulozit" ${sh.den ? "" : "disabled"}>Uložit termín</button></div></div></div>`;
  }

  const LIDE = ["Darina Konderlová", "Jakub Svoboda", "Lukáš Svoboda", "Marek Konderla"];
  function sheetVolby() {
    const sh = S.sheet;
    if (sh.typ === "technici") {
      return `<div class="sheet-backdrop" data-a="sheet-zavrit"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><span class="sheet-title">Technici zakázky</span><button type="button" class="sheet-close" aria-label="Zavřít" data-a="sheet-zavrit">✕</button></div><div class="sheet-options">${LIDE.map(
        (l) => {
          const on = sh.vyber.has(l);
          return `<button type="button" role="checkbox" aria-checked="${on}" class="sheet-option ${on ? "sheet-option-selected" : ""}" data-a="volba" data-v="${l}"><span class="sheet-check" aria-hidden="true">${on ? "✓" : ""}</span>${l}</button>`;
        },
      ).join("")}</div><div class="sheet-foot"><button type="button" class="btn btn-primary" data-a="sheet-ulozit">Hotovo (${sh.vyber.size})</button></div></div></div>`;
    }
    if (sh.typ === "zruseni") {
      return `<div class="sheet-backdrop" data-a="sheet-zavrit"><div class="sheet" role="dialog" aria-modal="true" aria-label="Zrušit zakázku"><div class="sheet-head"><span class="sheet-title">Zrušit zakázku</span><button type="button" class="sheet-close" aria-label="Zavřít" data-a="sheet-zavrit">✕</button></div><div class="sheet-scroll"><label class="field"><span class="field-label">Důvod zrušení</span><textarea id="nv-duvod" rows="3">${esc(
        sh.duvod,
      )}</textarea></label></div><div class="sheet-foot"><button type="button" class="btn btn-danger btn-block" data-a="zrusit-potvrdit">Zrušit zakázku</button></div></div></div>`;
    }
    if (sh.typ === "typ") {
      return `<div class="sheet-backdrop" data-a="sheet-zavrit"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><span class="sheet-title">Typ zakázky</span><button type="button" class="sheet-close" aria-label="Zavřít" data-a="sheet-zavrit">✕</button></div><div class="sheet-options">${[
        ["nova", "Nová"],
        ["oprava", "Oprava"],
      ]
        .map(([v, t]) => {
          const on = S.o.typ === v;
          return `<button type="button" role="radio" aria-checked="${on}" class="sheet-option ${on ? "sheet-option-selected" : ""}" data-a="typ" data-v="${v}"><span class="sheet-check" aria-hidden="true">${on ? "✓" : ""}</span>${t}</button>`;
        })
        .join("")}</div></div></div>`;
    }
    // podklady pro dodavatele
    const kusu = (p) => polozky(S.o).filter((i) => i.p === p).length;
    const soubory = [
      ["CSV pro Jack West · SEL-15", kusu("sel")],
      ["CSV pro Jack West · ESD", kusu("esd")],
    ].filter(([, n]) => n);
    return `<div class="sheet-backdrop" data-a="sheet-zavrit"><div class="sheet" role="dialog" aria-modal="true"><div class="sheet-head"><span class="sheet-title">Podklady pro dodavatele</span><button type="button" class="sheet-close" aria-label="Zavřít" data-a="sheet-zavrit">✕</button></div><div class="sheet-options">${soubory
      .map(([t, n]) => `<button type="button" class="nv-soubor" data-a="stahnout"><span>${t}<small>${n}${NB}${sklon(n, "položka", "položky", "položek")}</small></span><span aria-hidden="true">↓</span></button>`)
      .join("")}<button type="button" class="nv-soubor" data-a="stahnout"><span>XML pro dodavatele<small>všechny položky</small></span><span aria-hidden="true">↓</span></button></div></div></div>`;
  }

  // --- vykreslení náhledu -----------------------------------------------------
  const $ = (s) => document.querySelector(s);
  let toastCas = 0;

  function kresli() {
    const d = divak();
    const o = S.o;
    if (blokace(o, d).length) S.melChybet = true;
    const obsah = $("#nv-obsah");
    const y = obsah.scrollTop;
    let html = d.zar === "pc" ? pc(o, d) : tel(o, d);
    if (S.sheet) html += S.sheet.typ === "datum" ? sheetDatum(o, d) : sheetVolby();
    if (S.toast) html += `<div class="toast-stack" role="status"><div class="toast">${esc(S.toast)}</div></div>`;
    obsah.innerHTML = html;
    obsah.scrollTop = y;
    const pole = $("#nv-pole");
    if (pole) {
      pole.focus();
      const n = pole.value.length;
      try {
        pole.setSelectionRange(n, n);
      } catch (e) {
        /* e-mail a tel výběr nepodporují */
      }
    }
    const duvod = $("#nv-duvod");
    if (duvod) {
      duvod.focus();
      duvod.setSelectionRange(duvod.value.length, duvod.value.length);
    }
  }

  function rozmery() {
    const d = divak();
    const ram = $("#nv-ram");
    const obal = $("#nv-ram-obal");
    const scena = $("#nv-scena");
    const W = S.sirka;
    const H = d.zar === "pc" ? 900 : 844;
    ram.className = `vp ${d.zar === "pc" ? "vp-mouse" : "vp-touch"}${S.cela ? " vp-cela" : ""}`;
    ram.style.width = W + "px";
    ram.style.setProperty("--vp-h", H + "px");
    ram.style.height = S.cela ? "auto" : H + "px";
    const dostupna = scena.clientWidth;
    let k = Math.min(1, dostupna / W);
    if (S.zoom) k = Math.max(k, 0.62);
    ram.style.transform = k === 1 ? "none" : `scale(${k})`;
    obal.style.width = Math.round(W * k) + "px";
    obal.style.height = Math.round(ram.offsetHeight * k) + "px";
    const popis = $("#nv-popisek");
    if (popis) {
      const pct = Math.round(k * 100);
      popis.textContent = `${d.popis} · ${W} px${pct < 100 ? ` · zmenšeno na ${pct} %` : " · skutečná velikost"}`;
    }
    const zoomBtn = $("#nv-zoom");
    if (zoomBtn) {
      zoomBtn.hidden = dostupna / W >= 0.62;
      zoomBtn.textContent = S.zoom ? "Vejít do šířky" : "Zvětšit";
    }
  }

  function vse() {
    kresli();
    rozmery();
  }

  function toast(t) {
    S.toast = t;
    kresli();
    clearTimeout(toastCas);
    toastCas = setTimeout(() => {
      S.toast = "";
      kresli();
    }, 2600);
  }

  // --- ovládání nad náhledem --------------------------------------------------
  function skupina(nazev, volby, aktivni, akce) {
    return `<div class="ov-skupina"><span class="ov-nazev">${nazev}</span><div class="ov-volby" role="group" aria-label="${nazev}">${volby
      .map(([v, t]) => `<button type="button" class="ov-chip" aria-pressed="${String(v) === String(aktivni)}" data-o="${akce}" data-v="${v}">${t}</button>`)
      .join("")}</div></div>`;
  }
  function ovladani() {
    const d = divak();
    const varianty = variantyPro(S.faze, d);
    $("#nv-ovladani").innerHTML =
      skupina("Kdo se dívá", Object.entries(DIVAK).map(([k, v]) => [k, v.popis]), S.kdo, "kdo") +
      skupina("Stav", [...FAZE, "zruseno"].map((f) => [f, FAZE_NAZEV[f]]), S.faze, "faze") +
      (varianty.length ? skupina("Varianta", varianty, S.varianta, "varianta") : "") +
      skupina("Šířka", SIRKY[d.zar].map((s) => [s, s + " px"]), S.sirka, "sirka") +
      `<div class="ov-skupina"><span class="ov-nazev">Zátěž</span><div class="ov-volby"><button type="button" class="ov-chip" aria-pressed="${S.nejhorsi}" data-o="nejhorsi">Nejhorší případ</button></div></div>` +
      skupina("Náhled", [["", "Okno"], ["1", "Celá stránka"]], S.cela ? "1" : "", "cela");
  }

  function novyScenar() {
    S.o = zakazka(S.faze, S.varianta, S.nejhorsi);
    S.vyber = new Set();
    S.edit = null;
    S.sheet = null;
    S.mazu = false;
    S.melChybet = false;
    S.toast = "";
  }

  /** Jediný vstup pro ovládání i pro snímkovací skripty. */
  function nastav(zmeny) {
    const predZar = divak().zar;
    Object.assign(S, zmeny);
    const zar = divak().zar;
    if ("faze" in zmeny && !("varianta" in zmeny)) S.varianta = (VARIANTY[S.faze][0] || [""])[0];
    if (zar !== predZar && !("sirka" in zmeny)) S.sirka = zar === "pc" ? 1440 : SIRKY.tel.filter((s) => s <= Math.max(window.innerWidth, 390)).pop();
    if (zar !== predZar) S.vyber = new Set();
    let jinaVarianta = false;
    if (divak().role === "technik" && S.faze === "k_zamereni" && JEN_KANCELAR.has(S.varianta)) {
      S.varianta = "zamereno";
      jinaVarianta = true;
    }
    if ("faze" in zmeny || "varianta" in zmeny || "nejhorsi" in zmeny || jinaVarianta) novyScenar();
    S.edit = null;
    S.sheet = null;
    ovladani();
    vse();
    $("#nv-obsah").scrollTop = 0;
  }

  // --- akce v náhledu ---------------------------------------------------------
  function najdiRadek(klic) {
    const [karta, k] = klic.split(":");
    const radky = karta === "zakazka" ? radkyZakazky(S.o, divak()) : radkyZakaznika(S.o, divak());
    return radky.find((r) => r.k === k);
  }

  function otevri(klic) {
    const r = najdiRadek(klic);
    if (!r || !r.edit) return;
    const k = klic.split(":")[1];
    if (r.edit === "datum") {
      const den = k === "zamereni" ? S.o.zamereni : k === "montaz" ? S.o.montaz : dodaniSouhrn(S.o).ruzne.length === 1 ? dodaniSouhrn(S.o).od : null;
      S.sheet = { typ: "datum", cil: k, den, cas: k === "zamereni" ? S.o.zamereniCas : "", mesic: (den && den >= DNES ? den : DNES).slice(0, 7) };
    } else if (r.edit === "technici") S.sheet = { typ: "technici", vyber: new Set(S.o.technici) };
    else if (r.edit === "typ") S.sheet = { typ: "typ" };
    else S.edit = klic;
    kresli();
    document.querySelector(`#nv-obsah [data-row="${klic}"]`)?.scrollIntoView({ block: "nearest" });
  }

  function uloz() {
    const pole = $("#nv-pole");
    if (!pole || !S.edit) return;
    const [, k] = S.edit.split(":");
    const r = najdiRadek(S.edit);
    let v = pole.value.trim();
    if (r.edit === "castka") {
      if (v === "") v = "";
      else {
        const c = castka(v);
        if (c === null) {
          toast("Částku napiš číslem, nejvýš na haléře. Třeba 30806,50.");
          return;
        }
        v = c;
      }
    }
    S.o[k] = v;
    S.edit = null;
    kresli();
  }

  /** Klik na to, co chybí, vede rovnou na místo, kde se to doplní. */
  function jdiNa(k) {
    const o = S.o;
    const d = divak();
    if (k === "zakaznik") return otevri("zakaznik:" + ["jmeno", "telefon", "email", "adresa"].find((x) => !o[x]));
    if (k === "polozka") return toast("Otevře se formulář položky. Ten se nemění.");
    if (k === "cenaPrace") return otevri("zakazka:cenaPrace");
    if (k === "cenaZak") return otevri("zakazka:cenaZak");
    if (k === "faktura") return otevri("zakazka:faktura");
    if (k === "technik") return otevri("zakazka:technik");
    if (k === "montaz") return otevri("zakazka:montaz");
    if (k === "podpis") return toast("Otevře se obrazovka podpisu. Ta se nemění.");
    if (k === "dodani") {
      const s = dodaniSouhrn(o);
      // Část položek termín má: na PC rovnou vyber ty zbylé.
      if (s.chybi && s.chybi < s.pocet && d.zar === "pc") {
        S.vyber = new Set(polozky(o).filter((i) => !i.dodani).map((i) => i.id));
        kresli();
        const prvni = document.querySelector("#nv-obsah tr.nv-vybrano");
        prvni?.scrollIntoView({ block: "center" });
        return;
      }
      return otevri("zakazka:dodani");
    }
  }

  function posun(kam) {
    const o = S.o;
    if (kam === "k_fakturaci") {
      o.podepsano = o.montaz;
      toast("V appce teď zákazník podepíše. Tady rovnou K fakturaci.");
    } else toast(kam === "k_naceneni" ? "Odesláno k nacenění" : `Posunuto na „${FAZE_NAZEV[kam]}“`);
    o.faze = kam;
    S.faze = kam;
    S.varianta = "";
    S.vyber = new Set();
    S.melChybet = false;
    ovladani();
    kresli();
    $("#nv-obsah").scrollTop = 0;
  }

  function akce(a, el) {
    const o = S.o;
    switch (a) {
      case "edit":
        return otevri(el.dataset.klic);
      case "ulozit":
        return uloz();
      case "chip":
        return jdiNa(el.dataset.k);
      case "posun":
        return posun(el.dataset.k);
      case "kal":
        return toast("Termín se stáhne jako událost do kalendáře.");
      case "kopie":
        return toast("Zkopírováno");
      case "ukazka":
        return toast("V návrhu jen na ukázku. V appce beze změny.");
      case "polozka-nova":
        return toast("Otevře se formulář položky. Ten se nemění.");
      case "list":
        return toast("Stáhne se montážní list (PDF).");
      case "stahnout":
        S.sheet = null;
        return toast("Soubor se stáhne.");
      case "podklady":
        S.sheet = { typ: "podklady" };
        return kresli();
      case "obnovit":
        o.faze = o.zrusenoV;
        S.faze = o.faze;
        S.varianta = "prazdne";
        ovladani();
        return toast("Zakázka obnovená. Vrací se tam, kde byla.");
      case "zrusit":
        S.sheet = { typ: "zruseni", duvod: "" };
        return kresli();
      case "zrusit-potvrdit": {
        const duvod = $("#nv-duvod").value.trim();
        if (!duvod) return toast("Napiš důvod zrušení.");
        S.sheet = null;
        Object.assign(o, { zrusenoV: o.faze, zrusil: divak().jmeno, zrusenoKdy: DNES, duvod, faze: "zruseno" });
        S.faze = "zruseno";
        S.varianta = "";
        S.vyber = new Set();
        ovladani();
        return toast("Zakázka zrušená");
      }
      case "smazat":
        if (S.mazu) {
          S.mazu = false;
          return toast("V návrhu se nemaže.");
        }
        S.mazu = true;
        setTimeout(() => {
          S.mazu = false;
          kresli();
        }, 3000);
        return kresli();
      // výběr položek
      case "cb":
        S.vyber.has(el.dataset.id) ? S.vyber.delete(el.dataset.id) : S.vyber.add(el.dataset.id);
        return kresli();
      case "cb-mistnost": {
        const m = o.mistnosti[Number(el.dataset.m)].polozky;
        const cela = m.every((i) => S.vyber.has(i.id));
        m.forEach((i) => (cela ? S.vyber.delete(i.id) : S.vyber.add(i.id)));
        return kresli();
      }
      case "cb-vse": {
        const v = polozky(o);
        S.vyber = v.every((i) => S.vyber.has(i.id)) ? new Set() : new Set(v.map((i) => i.id));
        return kresli();
      }
      case "vyber-zrusit":
        S.vyber = new Set();
        return kresli();
      case "vyber-termin":
        S.sheet = { typ: "datum", cil: "vyber", den: null, cas: "", mesic: DNES.slice(0, 7) };
        return kresli();
      // sheety
      case "sheet-zavrit":
        S.sheet = null;
        return kresli();
      case "den":
        S.sheet.den = el.dataset.iso;
        S.sheet.mesic = el.dataset.iso.slice(0, 7);
        return kresli();
      case "cas":
        S.sheet.cas = S.sheet.cas === el.dataset.cas ? "" : el.dataset.cas;
        return kresli();
      case "mesic": {
        const [y, m] = S.sheet.mesic.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1 + Number(el.dataset.o), 1));
        S.sheet.mesic = dt.toISOString().slice(0, 7);
        return kresli();
      }
      case "volba":
        S.sheet.vyber.has(el.dataset.v) ? S.sheet.vyber.delete(el.dataset.v) : S.sheet.vyber.add(el.dataset.v);
        return kresli();
      case "typ":
        o.typ = el.dataset.v;
        S.sheet = null;
        return toast(`Typ: ${o.typ === "oprava" ? "Oprava" : "Nová"}`);
      case "sheet-ulozit": {
        const sh = S.sheet;
        S.sheet = null;
        if (sh.typ === "technici") {
          o.technici = LIDE.filter((l) => sh.vyber.has(l));
          return kresli();
        }
        if (sh.cil === "zamereni") {
          o.zamereni = sh.den;
          o.zamereniCas = sh.cas;
          return toast(`Zaměření ${datumCas(sh.den, sh.cas)}`);
        }
        if (sh.cil === "montaz") {
          o.montaz = sh.den;
          return toast(`Termín montáže ${datum(sh.den)}`);
        }
        if (sh.cil === "dodani") {
          polozky(o).forEach((i) => (i.dodani = sh.den));
          return toast(`Termín dodání ${datum(sh.den)}`);
        }
        const n = S.vyber.size;
        polozky(o).forEach((i) => S.vyber.has(i.id) && (i.dodani = sh.den));
        S.vyber = new Set();
        return toast(`Termín dodání ${datum(sh.den)} u${NB}${n}${NB}${sklon(n, "položky", "položek", "položek")}`);
      }
    }
  }

  function start() {
    const obsah = $("#nv-obsah");
    obsah.addEventListener("click", (e) => {
      const el = e.target.closest("[data-a]");
      if (!el || !obsah.contains(el)) return;
      // Klik do sheetu ho nezavírá, jen klik na pozadí nebo křížek.
      if (el.dataset.a === "sheet-zavrit" && el.classList.contains("sheet-backdrop") && e.target !== el) return;
      if (el.tagName === "A") e.preventDefault();
      akce(el.dataset.a, el);
    });
    obsah.addEventListener("input", (e) => {
      if (e.target.id === "nv-duvod" && S.sheet) S.sheet.duvod = e.target.value;
    });
    obsah.addEventListener("change", (e) => {
      if (e.target.id !== "nv-cas" || !S.sheet) return;
      S.sheet.cas = e.target.value.replace(/^0/, "");
      kresli();
    });
    obsah.addEventListener("keydown", (e) => {
      if (e.target.id !== "nv-pole") return;
      if (e.key === "Enter" && e.target.tagName === "INPUT") uloz();
      if (e.key === "Escape") {
        S.edit = null;
        kresli();
      }
    });
    $("#nv-ovladani").addEventListener("click", (e) => {
      const el = e.target.closest("[data-o]");
      if (!el) return;
      const o = el.dataset.o;
      if (o === "nejhorsi") return nastav({ nejhorsi: !S.nejhorsi });
      if (o === "cela") return nastav({ cela: el.dataset.v === "1" });
      nastav({ [o]: o === "sirka" ? Number(el.dataset.v) : el.dataset.v });
    });
    $("#nv-zoom")?.addEventListener("click", () => {
      S.zoom = !S.zoom;
      rozmery();
    });
    // Odkazy „ukaž" v textu návrhu přepnou náhled na daný stav.
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-ukaz]");
      if (!el) return;
      e.preventDefault();
      // Každé „Ukaž" začíná z běžných dat v okně, ať nezdědí zátěž z předchozího.
      nastav({ nejhorsi: false, cela: false, ...JSON.parse(el.dataset.ukaz) });
      $("#nahled").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    // Snímky dnešní appky: klik zvětší snímek na místě (odkaz ven by v artifactu nefungoval).
    document.addEventListener("click", (e) => {
      const fig = e.target.closest(".st-snimky figure");
      if (fig) fig.classList.toggle("st-velky");
    });
    window.addEventListener("resize", rozmery);
    // Na úzké obrazovce začni telefonem: PC náhled by byl čtvrtinový.
    const uzke = window.innerWidth < 760;
    S.kdo = uzke ? "technik-tel" : "kancelar-pc";
    S.faze = uzke ? "k_zamereni" : "k_naceneni";
    S.varianta = uzke ? "zamereno" : "prazdne";
    // Telefon: největší rámeček, který se na obrazovku vejde 1:1.
    S.sirka = uzke ? SIRKY.tel.filter((s) => s <= window.innerWidth).pop() || 320 : 1440;
    novyScenar();
    ovladani();
    vse();
    // písma se dotáhnou později a změní výšku rámečku
    document.fonts?.ready.then(rozmery);
  }

  window.D02 = { nastav, stav: S, hlasky: () => hlasky(S.o, divak()) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
