import { describe, expect, it } from "vitest";
import { orderUpdateBody } from "./api-contracts";
import { castkaDoPole, castkaHalere, castkaProUlozeni, jenCastka, money } from "./format";

// Cena zakázky a cena práce s desetinnou čárkou (H01 #9). Jedno parsování
// pro pole, server, blokace i zobrazení — ať se pravidla nerozejdou.
describe("částky", () => {
  it("čárka i tečka, nejvýš 2 desetinná místa", () => {
    expect(castkaHalere("30806,50")).toBe(3080650);
    expect(castkaHalere("30806.50")).toBe(3080650);
    expect(castkaHalere("30806,5")).toBe(3080650);
    expect(castkaHalere("30806")).toBe(3080600);
    expect(castkaHalere("30 806,50 Kč")).toBe(3080650);
    expect(castkaHalere("30806,505")).toBeNull();
    expect(castkaHalere("30,806.50")).toBeNull();
    expect(castkaHalere("dohodou")).toBeNull();
    expect(castkaHalere("")).toBeNull();
    expect(castkaHalere("-100")).toBeNull();
  });

  it("ukládá se jednotně, prázdno maže, nesmysl neprojde", () => {
    expect(castkaProUlozeni("30806,50")).toBe("30806.50");
    expect(castkaProUlozeni("30806.5")).toBe("30806.50");
    expect(castkaProUlozeni("30806,00")).toBe("30806");
    expect(castkaProUlozeni("030806")).toBe("30806");
    expect(castkaProUlozeni("  ")).toBe("");
    expect(castkaProUlozeni("12,345")).toBeNull();
  });

  it("zobrazuje se česky všude stejně", () => {
    expect(money("30806.50")).toBe("30 806,50 Kč");
    expect(money("30806,5")).toBe("30 806,50 Kč");
    expect(money("18400")).toBe("18 400 Kč");
    expect(money("1234567.05")).toBe("1 234 567,05 Kč");
    expect(money("0")).toBe("0 Kč");
  });

  it("stávající celočíselné a ručně psané hodnoty fungují beze změny", () => {
    expect(money("18 400")).toBe("18 400 Kč");
    expect(money("18.400")).toBe("18 400 Kč");
    expect(money("dohodou")).toBe("dohodou");
    expect(money("", "bez ceny")).toBe("bez ceny");
  });

  it("do pole česky s čárkou, píše se jen číslo a oddělovač", () => {
    expect(castkaDoPole("30806.50")).toBe("30806,50");
    expect(castkaDoPole("18400")).toBe("18400");
    expect(castkaDoPole("")).toBe("");
    expect(jenCastka("30 806,50 Kč")).toBe("30806,50");
  });

  it("server revaliduje: kontrakt uloží jednotný tvar, nesmysl odmítne u pole", () => {
    const ok = orderUpdateBody.parse({ price_customer: "30806,50", expected_updated_at: "x" });
    expect(ok.price_customer).toBe("30806.50");
    const prace = orderUpdateBody.parse({ price_montage: "3400", expected_updated_at: "x" });
    expect(prace.price_montage).toBe("3400");
    const spatne = orderUpdateBody.safeParse({ price_customer: "30806,505", expected_updated_at: "x" });
    expect(spatne.success).toBe(false);
    expect(spatne.error?.issues[0]?.message).toMatch(/^Cena zakázky: /);
    const text = orderUpdateBody.safeParse({ price_montage: "hodně", expected_updated_at: "x" });
    expect(text.error?.issues[0]?.message).toMatch(/^Cena práce: /);
  });
});
