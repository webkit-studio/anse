import { devices, expect, test, type Page } from "@playwright/test";

// L02 #8: technik (a kancelář na telefonu) se odhlásí ve Zprávy → ⚙ Nastavení.
// Odhlášení smaže cookie a skutečnou navigací odejde na přihlášení — z paměti
// zmizí cache dotazů a „Zpět" už neukáže data zakázek. Kancelář na monitoru
// se odhlašuje v levé navigaci stejnou cestou.

type Okno = Window & { predOdhlasenim?: boolean };

async function prihlasit(page: Page, code: string) {
  await page.goto("/login");
  await page.getByLabel("Přihlašovací kód").fill(code);
  await expect(page).not.toHaveURL(/\/login(\?|$)/);
  // Načtení po přihlášení musí doběhnout — jinak by čekání na „load" po
  // odhlášení chytilo tohle.
  await page.waitForLoadState("load");
  await expect(page.getByRole("navigation", { name: "Hlavní navigace" }).first()).toBeVisible();
}

async function bezSession(page: Page) {
  expect((await page.request.get("/api/me")).status()).toBe(401);
  expect((await page.context().cookies()).find((c) => c.name === "anse_session")).toBeUndefined();
}

test("technik: Zprávy → Nastavení → Odhlásit, Zpět pak neukáže zakázky", async ({ page }) => {
  await prihlasit(page, "111111");

  const jmeno = `E2E Odhlášení ${Date.now()}`;
  const c = await page.request.post("/api/contacts", {
    data: { name: jmeno, phone: "777 000 111", place: "Brno" },
  });
  expect(c.status()).toBe(201);
  const contactId = ((await c.json()) as { contact: { id: string } }).contact.id;
  const o = await page.request.post("/api/orders", { data: { contact_id: contactId } });
  expect(o.status()).toBe(201);

  // Seznam se jménem zákazníka zůstane v historii, odhlašuje se z Dnes.
  const nav = page.getByRole("navigation", { name: "Hlavní navigace" });
  await nav.getByRole("link", { name: /Zakázky/ }).click();
  await expect(page.getByText(jmeno).first()).toBeVisible();
  await nav.getByRole("link", { name: /Dnes/ }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole("button", { name: /^Zprávy/ }).click();
  await page.getByRole("button", { name: "Nastavení", exact: true }).click();
  const odhlasit = page.getByRole("button", { name: "Odhlásit" });
  await expect(odhlasit).toBeVisible();
  expect((await odhlasit.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await expect(page.getByText("Přihlášený účet: Jakub Svoboda")).toBeVisible();

  // Bez signálu odhlášení neprojde — řekne to toast a nikam se neodchází.
  await page.route("**/api/logout", (route) => route.abort("internetdisconnected"));
  await odhlasit.click();
  await expect(page.getByText(/^Odhlášení se nepodařilo\. Bez připojení/)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect((await page.request.get("/api/me")).status()).toBe(200);
  await page.unroute("**/api/logout");
  await expect(odhlasit).toBeEnabled();

  // Značka zmizí jen se skutečným načtením stránky (nová paměť = prázdná
  // cache). A s čím stará stránka odchází, zapíše pagehide — přesně tenhle
  // stav by prohlížeč po „Zpět" vrátil z back-forward cache (Playwright ji
  // vypíná, takže se to jinak ověřit nedá).
  await page.evaluate((hledej) => {
    (window as Okno).predOdhlasenim = true;
    addEventListener("pagehide", () => {
      sessionStorage.setItem(
        "e2e-odchod",
        JSON.stringify({
          cesta: location.pathname,
          prihlaseni: !!document.querySelector('input[autocomplete="current-password"]'),
          zakaznik: document.body.innerText.includes(hledej),
        }),
      );
    });
  }, jmeno);

  const nacteni = page.waitForEvent("load");
  await odhlasit.click();
  await nacteni;
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Přihlašovací kód")).toBeVisible();
  expect(await page.evaluate(() => (window as Okno).predOdhlasenim)).toBeUndefined();
  const odchod = await page.evaluate(() => JSON.parse(sessionStorage.getItem("e2e-odchod") ?? "null"));
  expect(odchod).toEqual({ cesta: "/login", prihlaseni: true, zakaznik: false });
  await bezSession(page);

  // Zpět vede na seznam zakázek — bez session skončí na přihlášení, bez dat.
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Přihlašovací kód")).toBeVisible();
  await expect(page.getByText(jmeno)).toHaveCount(0);
});

test("kancelář na telefonu má Odhlásit taky, na monitoru v levé navigaci", async ({ browser }) => {
  const telefon = await browser.newContext({
    ...devices["Pixel 7"],
    locale: "cs-CZ",
    baseURL: "http://localhost:5173",
  });
  const monitor = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "cs-CZ",
    baseURL: "http://localhost:5173",
  });
  try {
    const p = await telefon.newPage();
    await prihlasit(p, "999999");
    await p.getByRole("button", { name: /^Zprávy/ }).click();
    await p.getByRole("button", { name: "Nastavení", exact: true }).click();
    await expect(p.getByText("Přihlášený účet: Marek Konderla")).toBeVisible();
    await p.getByRole("button", { name: "Odhlásit" }).click();
    await expect(p).toHaveURL(/\/login$/);
    await bezSession(p);

    const m = await monitor.newPage();
    await prihlasit(m, "999999");
    await m.evaluate(() => {
      (window as Okno).predOdhlasenim = true;
    });
    const nacteni = m.waitForEvent("load");
    await m.locator(".rail").getByRole("button", { name: "Odhlásit" }).click();
    await nacteni;
    await expect(m).toHaveURL(/\/login$/);
    await expect(m.getByLabel("Přihlašovací kód")).toBeVisible();
    expect(await m.evaluate(() => (window as Okno).predOdhlasenim)).toBeUndefined();
    await bezSession(m);
  } finally {
    await telefon.close();
    await monitor.close();
  }
});

// H01 #9: rozepsaná položka nesmí na sdíleném telefonu zůstat dalšímu.
// Odhlášení se napřed zeptá, Zrušit nic nesmaže, Odhlásit smaže všechno.
test("rozepsaná položka: odhlášení se zeptá a po novém přihlášení žádný draft", async ({ page }) => {
  await prihlasit(page, "111111");
  const c = await page.request.post("/api/contacts", {
    data: { name: `E2E Rozepsaná ${Date.now()}`, phone: "777 000 222" },
  });
  const contactId = ((await c.json()) as { contact: { id: string } }).contact.id;
  const o = await page.request.post("/api/orders", { data: { contact_id: contactId } });
  const orderId = ((await o.json()) as { id: string }).id;

  const drafty = () =>
    page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("anse-draft:")));

  // rozepsat položku (draft se ukládá s krátkým zpožděním)
  await page.goto(`/zakazky/${orderId}`);
  await page.getByRole("button", { name: "Přidat první položku" }).click();
  await page.locator(".product-tile").first().click();
  await page.locator("#f-sirka").fill("900");
  await expect.poll(drafty).toHaveLength(1);

  await page.goto("/");
  await page.getByRole("button", { name: /^Zprávy/ }).click();
  await page.getByRole("button", { name: "Nastavení", exact: true }).click();
  const odhlasit = page.locator(".sheet-odhlasit").getByRole("button", { name: "Odhlásit" });
  await odhlasit.click();

  const dialog = page.getByRole("alertdialog", { name: "Odhlásit se?" });
  await expect(dialog).toContainText("Máš rozepsané položky (1). Odhlášením se smažou.");
  // Zrušit: nic se nestane, draft zůstává, uživatel je přihlášený.
  await dialog.getByRole("button", { name: "Zrušit" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await drafty()).toHaveLength(1);
  expect((await page.request.get("/api/me")).status()).toBe(200);

  await odhlasit.click();
  const nacteni = page.waitForEvent("load");
  await dialog.getByRole("button", { name: "Odhlásit" }).click();
  await nacteni;
  await expect(page).toHaveURL(/\/login$/);
  await bezSession(page);
  expect(await drafty()).toEqual([]);

  // po novém přihlášení je formulář prázdný
  await prihlasit(page, "111111");
  expect(await drafty()).toEqual([]);
  await page.goto(`/zakazky/${orderId}`);
  await page.getByRole("button", { name: "Přidat první položku" }).click();
  await page.locator(".product-tile").first().click();
  await expect(page.locator("#f-sirka")).toHaveValue("");
});
