import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// Smoke celé linky: kontakt → zakázka → údaje zákazníka → položka → cena práce
// → k nacenění → (kancelář) cena + termín → objednáno → (technik) termín montáže
// → podpis → hotovo → (kancelář) faktura. Mobilní viewport, česká lokalizace.

const SUFFIX = Date.now();
const CONTACT = `E2E Novák ${SUFFIX}`;

test.describe.configure({ mode: "serial" });

/** Výběr v našem SelectSheet: tap na trigger → tap na možnost. */
async function pickSheet(page: Page, triggerId: string, index = 0) {
  await page.locator(`#${triggerId}`).click();
  await page.locator(".sheet-option").nth(index).click();
}

async function login(page: Page, code: string) {
  await page.goto("/login");
  await page.getByLabel("Přihlašovací kód").fill(code);
  // Čeká na odchod z /login. Dřívější /\/(?!login)/ sedělo i na „http://…/login"
  // (lomítka ve schématu), takže helper vracel dřív, než přihlášení doběhlo.
  await expect(page).not.toHaveURL(/\/login(\?|$)/);
}

let orderUrl = "";

test("technik: kontakt → zakázka → položka → cena práce → k nacenění", async ({ page }) => {
  await login(page, "111111");

  // Dnes: pozdrav a spodní navigace se třemi cíli
  await expect(page.getByRole("navigation", { name: "Hlavní navigace" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Kontakty/ })).toBeVisible();

  // nový kontakt — stačí jméno nebo telefon
  await page.goto("/kontakty/novy");
  await page.getByLabel("Jméno").fill(CONTACT);
  await page.locator("#c-phone").fill("608 123 456");
  await page.getByLabel("Místo").fill("Ostrava-Poruba");
  await page.getByRole("button", { name: "Založit kontakt" }).click();
  await expect(page.getByRole("heading", { name: CONTACT })).toBeVisible();

  // poznámka zůstává u kontaktu
  await page.getByLabel("Nová poznámka").fill("Volal kvůli sítím do oken.");
  await page.getByRole("button", { name: "Přidat poznámku" }).click();
  await expect(page.getByText("Volal kvůli sítím do oken.")).toBeVisible();

  // zakázka vzniká zadáním termínu zaměření
  await page.getByRole("button", { name: "Zaměřit", exact: true }).click();
  await page.locator(".sheet").getByRole("button", { name: "Zaměřit" }).click();
  await expect(page).toHaveURL(/\/zakazky\/[0-9a-f-]{36}$/);
  orderUrl = page.url();

  // Měřit jde hned. Chybějící údaje zákazníka drží až odeslání k nacenění,
  // nikoli zakládání položek — technik měří dřív, než se dostane k papírování.
  await page.getByRole("button", { name: "Přidat první položku" }).click();
  await expect(page).toHaveURL(/\/polozka\/nova$/);

  // výběr produktu → formulář podle definice dodavatele
  await expect(page.getByRole("heading", { name: "Co zaměřujeme" })).toBeVisible();
  await page.locator(".product-tile").first().click();
  await expect(page.getByText(/Povinná \d+\/\d+/)).toBeVisible();

  // místnost + rozměry + selecty
  await page.locator(".chip", { hasText: "Kuchyně" }).first().click();
  await page.locator("#f-sirka").fill("900");
  await page.locator("#f-vyska").fill("1400");
  for (const id of ["f-barva_profilu", "f-sitovina", "f-barva_sitoviny", "f-typ_uchyceni"]) {
    await pickSheet(page, id);
  }
  await page.getByRole("button", { name: "Uložit položku" }).click();
  await expect(page).toHaveURL(orderUrl);
  await expect(page.getByText("Kuchyně")).toBeVisible();

  // Co chybí, se doplňuje rovnou v řádku — ne na jiné obrazovce.
  await page.getByRole("button", { name: "Doplnit údaje zákazníka" }).click();
  await page.locator('[data-row="email"] input').fill("novak@example.cz");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-row="email"]')).toContainText("novak@example.cz");

  // Potvrzení FAJFKOU, ne Enterem: tlačítko sedí ve stejném slotu jako tužka,
  // takže dokud stisk bral fokus inputu, uložilo se, řádek se překreslil a
  // puštění myši dopadlo na tužku, která editaci hned zase otevřela — se starou
  // hodnotou. Kontroluje se i to, že se nová hodnota ukáže hned.
  await page.locator('[data-row="adresa"] .value-row-edit').click();
  await page.locator('[data-row="adresa"] input').fill("Nádražní 12, Ostrava");
  await page.locator('[data-row="adresa"] [title="Uložit"]').click();
  await expect(page.locator('[data-row="adresa"] input')).toHaveCount(0);
  await expect(page.locator('[data-row="adresa"]')).toContainText("Nádražní 12, Ostrava");

  // bez ceny práce nejde odeslat — CTA rovnou říká, co chybí
  await page.getByRole("button", { name: "Doplnit cenu práce" }).click();
  await expect(page).toHaveURL(/\/cena$/);
  await expect(page.getByText("Poslední krok")).toBeVisible();
  await page.locator(".preset", { hasText: "Půl dne" }).click();
  await page.getByRole("button", { name: "Odeslat k nacenění" }).click();

  await expect(page).toHaveURL(orderUrl);
  await expect(page.getByText("Čeká na kancelář")).toBeVisible();
});

test("technik cenu zakázky nevidí ani v API", async ({ request }) => {
  await request.post("/api/login", { data: { code: "111111" } });
  const id = orderUrl.split("/").pop();
  const res = await request.get(`/api/orders/${id}`);
  const body = (await res.json()) as { order: Record<string, unknown> };
  expect(body.order).not.toHaveProperty("price_customer");
  expect(body.order.price_montage).toBeTruthy();
});

// Kancelář pracuje na desktopu — na telefonu vidí technikův pohled (zadání §1).
test.describe("kancelář (desktop)", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  // Marek je kancelář, a přesto měří. Položky zadá stejným formulářem jako
  // technik, rovnou z detailu zakázky (S02 #3).
  test("kancelář přidá, upraví a smaže položku ze zaměření", async ({ page }) => {
    // Přihlášení přes API sdílí cookie se stránkou — data se zakládají hned.
    await page.request.post("/api/login", { data: { code: "999999" } });
    const kontakt = (await (
      await page.request.post("/api/contacts", {
        data: { name: `E2E Měří kancelář ${SUFFIX}`, phone: "608 777 888", place: "Opava" },
      })
    ).json()) as { contact: { id: string } };
    const { id } = (await (
      await page.request.post("/api/orders", {
        data: { contact_id: kontakt.contact.id, measured_at: "2026-11-20", measured_time: "10:00" },
      })
    ).json()) as { id: string };

    await page.goto(`/zakazky/${id}`);
    await page.getByRole("link", { name: /Přidat položku/ }).click();
    await expect(page).toHaveURL(/\/polozka\/nova$/);
    await page.locator(".product-tile").first().click();
    await page.locator(".chip", { hasText: "Ložnice" }).first().click();
    await page.locator("#f-sirka").fill("800");
    await page.locator("#f-vyska").fill("1200");
    for (const fid of ["f-barva_profilu", "f-sitovina", "f-barva_sitoviny", "f-typ_uchyceni"]) {
      await pickSheet(page, fid);
    }
    await page.getByRole("button", { name: "Uložit položku" }).click();
    await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`));
    const radek = page.locator("tr.row-link", { hasText: "Ložnice" });
    await expect(radek).toContainText("800 × 1200");

    // úprava: rozbalit řádek → Upravit → stejný formulář
    await radek.click();
    await page.getByRole("link", { name: "Upravit" }).click();
    await page.locator("#f-sirka").fill("850");
    await page.getByRole("button", { name: "Uložit změny" }).click();
    await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`));
    await expect(radek).toContainText("850 × 1200");

    // smazání z formuláře položky (s potvrzením)
    await radek.click();
    await page.getByRole("link", { name: "Upravit" }).click();
    await page.getByRole("button", { name: "Smazat položku" }).click();
    await page.getByRole("button", { name: "Opravdu smazat?" }).click();
    await expect(page).toHaveURL(new RegExp(`/zakazky/${id}$`));
    await expect(page.getByText(/Zatím žádné položky/)).toBeVisible();
  });

  test("nacenění → objednáno", async ({ page }) => {
    await login(page, "999999");
    await page.goto(orderUrl);

    // Objednávka k dodavateli: portál JW ji načte ze souboru. Kontroluje se
    // celý řetěz — tlačítko, routa, sestavení souboru — ne jen že něco spadlo.
    const [soubor] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /CSV pro Jack West/ }).click(),
    ]);
    expect(soubor.suggestedFilename()).toMatch(/^jackwest-SEL-15-.*\.csv$/);
    const csv = readFileSync(await soubor.path(), "utf8");
    const radky = csv
      .replace(/^\ufeff/, "")
      .trimEnd()
      .split("\r\n");
    expect(csv.startsWith("\ufeff")).toBe(true);
    expect(radky[2]).toMatch(/^Vase_znacka;Pozadovany_Datum;Komentar;Vyrobek;/);
    const kody = radky[2]!.split(";");
    const data = radky[3]!.split(";");
    expect(data[kody.indexOf("Vyrobek")]).toBe("SEL-15");
    expect(data[kody.indexOf("Sirka")]).toBe("900");
    expect(data[kody.indexOf("Vyska")]).toBe("1400");
    expect(data[kody.indexOf("Pozice")]).toBe("Kuchyně 1");

    // Druhý „dodavatel": oprava nemá podkategorii → společný termín Ostatní.
    const id = orderUrl.split("/").pop()!;
    const detail = (await (await page.request.get(`/api/orders/${id}`)).json()) as {
      items: { product_type_id: string; room_id: string }[];
    };
    const oprava = await page.request.post("/api/items", {
      data: {
        kind: "oprava",
        order_id: id,
        room: { id: detail.items[0]!.room_id },
        product_type_id: detail.items[0]!.product_type_id,
        defect_note: "Utržená šňůra",
        note: "",
      },
    });
    expect(oprava.status()).toBe(201);
    await page.reload();

    // panel fáze: cena zakázky + termín pro každého dodavatele, teprve pak Objednáno
    await expect(page.getByRole("button", { name: "Objednáno" })).toBeDisabled();
    // Cena s desetinnou čárkou (H01 #9): tři desetinná místa hlásí pole hned,
    // 30806,50 se uloží jednotně a vrátí se česky.
    await page.locator("#p-cena").fill("30806,505");
    await page.locator("#p-cena").blur();
    await expect(page.getByText(/Zadej částku, např\. 30806 nebo 30806,50/)).toBeVisible();
    await page.locator("#p-cena").fill("30806,50");
    await page.locator("#p-cena").blur();
    await expect(page.getByText(/Zadej částku, např\. 30806 nebo 30806,50/)).toHaveCount(0);
    await expect
      .poll(async () => {
        const r = (await (await page.request.get(`/api/orders/${id}`)).json()) as {
          order: { price_customer: string };
        };
        return r.order.price_customer;
      })
      .toBe("30806.50");
    await expect(page.locator("#p-cena")).toHaveValue("30806,50");
    // Server formát revaliduje — API bez formuláře nesmysl neuloží.
    const { order: predCenou } = (await (await page.request.get(`/api/orders/${id}`)).json()) as {
      order: { updated_at: string };
    };
    const spatnaCena = await page.request.patch(`/api/orders/${id}`, {
      data: { price_customer: "30806,505", expected_updated_at: predCenou.updated_at },
    });
    expect(spatnaCena.status()).toBe(400);
    await page.locator("#dodani-jackwest").click();
    await page.locator(".calendar-day:not(:disabled)").nth(10).click();
    await expect(page.locator("#dodani-jackwest")).not.toContainText("Vyber datum");

    // jeden termín ze dvou nestačí — server to odmítne a UI vypíše, komu chybí
    await expect(page.getByText("Chybí: Termín dodání (Ostatní).")).toBeVisible();
    await expect(page.getByRole("button", { name: "Objednáno" })).toBeDisabled();
    const predcasne = await page.request.post(`/api/orders/${id}/phase`, {
      data: { to: "k_montazi", expected: "k_naceneni", reason: "" },
    });
    expect(predcasne.status()).toBe(422);

    await page.locator("#dodani-ostatni").click();
    await page.locator(".calendar-day:not(:disabled)").nth(5).click();

    // Kdo montuje: měřil Jakub, montovat jde s ním Darina — přidá se k zakázce.
    // Uložení termínu posune updated_at; výběr až po načtení nové verze, jinak 409.
    await page.waitForLoadState("networkidle");
    await page.locator("#p-montuje").click();
    await page.locator(".sheet-option", { hasText: "Darina Konderlová" }).click();
    await page.locator(".sheet").getByRole("button", { name: "Zavřít" }).click();
    await expect(page.locator("#p-montuje")).toContainText("Darina Konderlová");

    await page.getByRole("button", { name: "Objednáno" }).click();
    await expect(page.getByText("K montáži").first()).toBeVisible();

    // cena česky v detailu (po objednání už mimo panel) i v seznamu zakázek
    await expect(page.locator('[data-row="cena-zakazky"]')).toContainText("30 806,50 Kč");
    await page.goto("/zakazky");
    await expect(page.locator("tr.row-link", { hasText: CONTACT })).toContainText("30 806,50 Kč");

    // přidaná montážnice se dozví o zakázce i o termínu dodání
    const darina = await page.context().browser()!.newContext({ baseURL: "http://localhost:5173" });
    await darina.request.post("/api/login", { data: { code: "555555" } });
    const { notifications } = (await (await darina.request.get("/api/notifications")).json()) as {
      notifications: { event: string; order_id: string }[];
    };
    const udalosti = notifications.filter((n) => n.order_id === id).map((n) => n.event);
    expect(udalosti).toContain("nova_zakazka");
    expect(udalosti).toContain("termin_dodani");
    await darina.close();
  });

  test("po objednání jde termín změnit a technik dostane zprávu", async ({ page, request }) => {
    await login(page, "999999");
    await page.goto(orderUrl);
    const id = orderUrl.split("/").pop()!;

    // ve fázi K montáži je pořád výběr data, ne jen text
    await page.locator("#dodani-jackwest").click();
    await page.locator(".calendar-day:not(:disabled)").nth(20).click();
    await expect(page.locator("#dodani-jackwest")).not.toContainText("Vyber datum");

    // souhrnné term_dodani = nejpozdější z termínů dodavatelů
    const { order, dodani } = (await (await page.request.get(`/api/orders/${id}`)).json()) as {
      order: { term_dodani: string };
      dodani: { dodavatel: string; term: string }[];
    };
    expect(dodani.map((r) => r.dodavatel)).toEqual(["jackwest", ""]);
    expect(order.term_dodani).toBe(dodani.map((r) => r.term).sort().at(-1));

    // přidělený technik má in-app notifikaci o změně
    await request.post("/api/login", { data: { code: "111111" } });
    const { notifications } = (await (await request.get("/api/notifications")).json()) as {
      notifications: { event: string; order_id: string; body: string }[];
    };
    const zmena = notifications.find((n) => n.event === "zmena_dodani" && n.order_id === id);
    expect(zmena?.body).toContain("změna dodání Jack West");
  });
});

test("technik: montáž → podpis → hotovo", async ({ page }) => {
  await login(page, "111111");
  await page.goto(orderUrl);
  // dva dodavatelé = dva termíny, technik vidí oba (jen data)
  await expect(page.getByText("Dodání · Jack West")).toBeVisible();
  await expect(page.getByText("Dodání · Ostatní")).toBeVisible();

  // Podpis až po termínu montáže (H01 #9): bez termínu chybí jen termín
  // a patka vede rovnou k němu, ne k podpisu.
  const lista = page.locator(".warn-bar", { hasText: "Než pošleš dál" });
  await expect(lista.getByRole("button", { name: "Termín montáže" })).toBeVisible();
  await expect(lista.getByRole("button", { name: "Podpis zákazníka" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Podepsat" })).toHaveCount(0);
  await page.getByRole("button", { name: "Zadat termín montáže" }).click();
  await page.getByRole("button", { name: "Uložit termín" }).click();
  await expect(lista.getByRole("button", { name: "Podpis zákazníka" })).toBeVisible();
  await expect(lista.getByRole("button", { name: "Termín montáže" })).toHaveCount(0);

  // bez podpisu server montáž dál nepustí
  const bezPodpisu = await page.request.post(`/api/orders/${orderUrl.split("/").pop()}/phase`, {
    data: { to: "k_fakturaci", expected: "k_montazi", reason: "" },
  });
  expect(bezPodpisu.status()).toBe(422);
  expect(((await bezPodpisu.json()) as { blocking: string[] }).blocking).toEqual(["Podpis zákazníka"]);

  // podpis: bez něj se Hotovo neodešle
  await page.getByRole("button", { name: "Podepsat" }).click();
  await expect(page).toHaveURL(/\/montaz$/);
  await expect(page.getByRole("button", { name: "Nejdřív podpis" })).toBeDisabled();

  await page.getByRole("button", { name: "Podepsat" }).click();
  const canvas = page.locator("canvas.signature-canvas");
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i < 10; i++) {
    await page.mouse.move(box.x + 40 + i * 20, box.y + box.height / 2 + Math.sin(i) * 20);
  }
  await page.mouse.up();
  await page.getByRole("button", { name: /Uložit podpis/ }).click();

  await page.getByRole("button", { name: "✓ Hotovo" }).click();
  await expect(page).toHaveURL(orderUrl);
  // technik vidí fakturaci jako hotovou práci
  await expect(page.getByText("Hotovo").first()).toBeVisible();
});

// Fakturace přijde na řadu, až technik odevzdá podepsanou montáž.
test.describe("kancelář: fakturace (desktop)", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test("faktura odemkne montážní list", async ({ page }) => {
    await login(page, "999999");
    await page.goto(orderUrl);
    await expect(page.getByRole("button", { name: "Stáhnout montážní list" })).toBeDisabled();
    await page.locator("#p-fa").fill(`E2E-${SUFFIX}`);
    await page.locator("#p-fa").blur();
    await expect(page.getByRole("button", { name: "Stáhnout montážní list" })).toBeEnabled();

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Stáhnout montážní list" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.pdf$/);
  });
});

// --- S03 #4: typ zakázky Nová / Oprava ---------------------------------------
// Oprava se volí jedním klepnutím při založení a odznak „Oprava" pak nese
// všude, kde se zakázka vypisuje. Nová zakázka odznak nemá (méně šumu).

const OPRAVA = `E2E Oprava ${SUFFIX}`;
let opravaUrl = "";
let opravaKontakt = "";

test("technik založí opravu jedním klepnutím → odznak v detailu, seznamu, na Dnes i u kontaktu", async ({
  page,
}) => {
  // Přihlášení přes API sdílí cookie se stránkou — kontakt se založí hned.
  await page.request.post("/api/login", { data: { code: "111111" } });
  const kontakt = (await (
    await page.request.post("/api/contacts", {
      data: { name: OPRAVA, phone: "608 333 444", place: "Kolín" },
    })
  ).json()) as { contact: { id: string } };
  opravaKontakt = kontakt.contact.id;

  // Volba typu sedí v sheetu s termínem zaměření, výchozí je Nová.
  await page.goto(`/kontakty/${opravaKontakt}`);
  await page.getByRole("button", { name: "Zaměřit", exact: true }).click();
  const sheet = page.locator(".sheet");
  await expect(sheet.getByRole("button", { name: "Nová" })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "Oprava" }).click();
  await sheet.getByRole("button", { name: "Zaměřit" }).click();
  await expect(page).toHaveURL(/\/zakazky\/[0-9a-f-]{36}$/);
  opravaUrl = page.url();

  // detail technika: odznak u jména a přepínač typu
  await expect(page.locator(".badge-oprava")).toHaveText("Oprava");
  const typ = page.locator('[data-row="typ"]');
  await expect(typ.locator(".chip", { hasText: "Oprava" })).toHaveAttribute("aria-pressed", "true");

  // „Přidat položku" u opravy rovnou nabízí typ Oprava (o klepnutí méně)
  await page.getByRole("button", { name: "Přidat první položku" }).click();
  await expect(page.getByRole("heading", { name: "Co opravujeme" })).toBeVisible();
  await expect(page.locator(".chip", { hasText: "Oprava" })).toHaveAttribute("aria-pressed", "true");

  // seznam zakázek a Dnes
  await page.goto("/zakazky");
  await expect(page.locator(".card", { hasText: OPRAVA }).locator(".badge-oprava")).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".card", { hasText: OPRAVA }).locator(".badge-oprava")).toBeVisible();

  // historie kontaktu
  await page.goto(`/kontakty/${opravaKontakt}`);
  const historie = page.locator("section", {
    has: page.getByRole("heading", { name: "Zakázky kontaktu" }),
  });
  await expect(historie.locator(".badge-oprava")).toHaveCount(1);

  // Přidělený technik typ přepne sám — nová odznak ztratí, oprava ho vrátí.
  await page.goto(opravaUrl);
  await typ.locator(".chip", { hasText: "Nová" }).click();
  await expect(page.locator(".badge-oprava")).toHaveCount(0);
  await expect(typ.locator(".chip", { hasText: "Nová" })).toHaveAttribute("aria-pressed", "true");
  await typ.locator(".chip", { hasText: "Oprava" }).click();
  await expect(page.locator(".badge-oprava")).toHaveText("Oprava");
});

test("typ zakázky server revaliduje a cizí zakázku technik nepřepne", async ({ request }) => {
  // neznámý typ neprojde
  await request.post("/api/login", { data: { code: "111111" } });
  const id = opravaUrl.split("/").pop()!;
  const { order } = (await (await request.get(`/api/orders/${id}`)).json()) as {
    order: { kind: string; updated_at: string };
  };
  expect(order.kind).toBe("oprava");
  const spatne = await request.patch(`/api/orders/${id}`, {
    data: { kind: "servis", expected_updated_at: order.updated_at },
  });
  expect(spatne.status()).toBe(400);

  // kancelář založí zakázku bez přidělení (default nikdo) — technik na ni nedosáhne
  await request.post("/api/login", { data: { code: "999999" } });
  const kontakt = (await (
    await request.post("/api/contacts", { data: { name: `E2E Cizí ${SUFFIX}` } })
  ).json()) as { contact: { id: string } };
  const cizi = (await (
    await request.post("/api/orders", { data: { contact_id: kontakt.contact.id, kind: "oprava" } })
  ).json()) as { id: string };
  const ciziDetail = (await (await request.get(`/api/orders/${cizi.id}`)).json()) as {
    order: { kind: string; updated_at: string };
  };
  expect(ciziDetail.order.kind).toBe("oprava");

  await request.post("/api/login", { data: { code: "111111" } });
  const prepnuti = await request.patch(`/api/orders/${cizi.id}`, {
    data: { kind: "nova", expected_updated_at: ciziDetail.order.updated_at },
  });
  expect(prepnuti.status()).toBe(404);

  // Zrušená zakázka typ drží — ani kancelář ho nepřepne (nejdřív obnovit).
  await request.post("/api/login", { data: { code: "999999" } });
  const zruseni = await request.post(`/api/orders/${cizi.id}/phase`, {
    data: { to: "zruseno", expected: "k_zamereni", reason: "E2E zákazník nechce" },
  });
  expect(zruseni.ok()).toBe(true);
  const zrusena = (await (await request.get(`/api/orders/${cizi.id}`)).json()) as {
    order: { updated_at: string };
  };
  const pozde = await request.patch(`/api/orders/${cizi.id}`, {
    data: { kind: "nova", expected_updated_at: zrusena.order.updated_at },
  });
  expect(pozde.status()).toBe(400);
});

test.describe("kancelář: opravy (desktop)", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  test("oprava má odznak v tabulce, filtru Opravy i v detailu", async ({ page }) => {
    await login(page, "999999");
    await page.goto("/zakazky");
    const radek = page.locator("tr.row-link", { hasText: OPRAVA });
    await expect(radek.locator(".badge-oprava")).toBeVisible();

    // Filtr Opravy jde napříč fázemi a novou zakázku nepustí.
    await page.getByRole("button", { name: "Opravy", exact: true }).click();
    await expect(page).toHaveURL(/faze=opravy/);
    await expect(radek).toBeVisible();
    await expect(page.locator("tr.row-link", { hasText: CONTACT })).toHaveCount(0);

    // detail kanceláře: odznak u fáze a přepínač typu
    await radek.click();
    await expect(page).toHaveURL(opravaUrl);
    await expect(page.locator(".badge-oprava")).toHaveText("Oprava");
    await expect(
      page.locator('[data-row="typ"] .chip', { hasText: "Oprava" }),
    ).toHaveAttribute("aria-pressed", "true");

    // i z kanceláře „Přidat položku" rovnou nabídne opravu
    await page.getByRole("link", { name: /Přidat položku/ }).click();
    await expect(page.getByRole("heading", { name: "Co opravujeme" })).toBeVisible();
  });
});

// --- H01 #9: zrušené mimo „Čeká", štítek termínu zaměření na Dnes -------------

test("zrušená zakázka technika není v Moje ani Čeká, je v Archivu; Dnes ukáže termín zaměření", async ({
  page,
}) => {
  await page.request.post("/api/login", { data: { code: "111111" } });
  const zitra = new Date(Date.now() + 86_400_000);
  const zitraIso = `${zitra.getFullYear()}-${String(zitra.getMonth() + 1).padStart(2, "0")}-${String(zitra.getDate()).padStart(2, "0")}`;

  // Technik-zakladatel se přiděluje sám — obě zakázky jsou jeho.
  async function zakazka(jmeno: string, cas: string | null) {
    const { contact } = (await (
      await page.request.post("/api/contacts", { data: { name: jmeno, phone: "608 555 666" } })
    ).json()) as { contact: { id: string } };
    const res = await page.request.post("/api/orders", {
      data: { contact_id: contact.id, measured_at: zitraIso, measured_time: cas },
    });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { id: string }).id;
  }
  const ZRUSENA = `E2E Zrušená ${SUFFIX}`;
  const ZIVA = `E2E Živá ${SUFFIX}`;
  const zrusenaId = await zakazka(ZRUSENA, null);
  await zakazka(ZIVA, "14:00");
  const zruseni = await page.request.post(`/api/orders/${zrusenaId}/phase`, {
    data: { to: "zruseno", expected: "k_zamereni", reason: "E2E zákazník si to rozmyslel" },
  });
  expect(zruseni.ok()).toBe(true);

  const sekce = (titulek: string) =>
    page.locator("section.queue", { has: page.locator(".queue-title", { hasText: titulek }) });

  await page.goto("/zakazky");
  await expect(sekce("Moje").locator(".card", { hasText: ZIVA })).toBeVisible();
  await expect(page.locator(".card", { hasText: ZRUSENA })).toHaveCount(0);
  // „Čeká" drží jen K nacenění — žádná zrušená, hotová ani k fakturaci.
  await expect(sekce("Čeká").locator(".card").filter({ hasNotText: "K nacenění" })).toHaveCount(0);

  await page.getByRole("button", { name: "Archiv", exact: true }).click();
  await expect(sekce("Archiv").locator(".card", { hasText: ZRUSENA })).toBeVisible();
  await expect(page.locator(".card", { hasText: ZIVA })).toHaveCount(0);

  // API: „aktivni" archiv vůbec neposílá
  const { orders } = (await (await page.request.get("/api/orders?filter=aktivni")).json()) as {
    orders: { phase: string }[];
  };
  expect(orders.length).toBeGreaterThan(0);
  expect(orders.filter((o) => ["k_fakturaci", "hotovo", "zruseno"].includes(o.phase))).toEqual([]);

  // Dnes: karta K zaměření nese štítek termínu, bez času jen datum
  await page.goto("/");
  await expect(page.locator(".card", { hasText: ZIVA }).locator(".badge-warn")).toHaveText(
    /^Zaměření \d{1,2}\. \d{1,2}\.( \d{4})? · 14:00$/,
  );
  await expect(page.locator(".card", { hasText: ZRUSENA })).toHaveCount(0);
});
