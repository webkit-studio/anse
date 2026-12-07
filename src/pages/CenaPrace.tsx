import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { HOURLY_RATE } from "@shared/types";
import { castkaDoPole, castkaHalere, jenCastka, money } from "@shared/format";
import { api, isConflict } from "../api/client";
import { useInvalidateOrder, useOrder } from "../api/hooks";
import { TechDetailFramed } from "../components/Shell";
import { useToast } from "../components/Toast";
import { Button, Spinner } from "../components/ui";

/** Presety podle sazby — technik si cenu určuje sám, tohle je jen zkratka. */
const PRESETS = [
  { label: "2 hodiny", hours: 2 },
  { label: "Půl dne", hours: 4 },
  { label: "Celý den", hours: 8 },
  { label: "Dva dny", hours: 16 },
];

export default function CenaPracePage() {
  const { orderId = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const detail = useOrder(orderId);
  const invalidate = useInvalidateOrder();
  const order = detail.data?.order;

  const [value, setValue] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [chyba, setChyba] = useState("");

  useEffect(() => {
    if (!order || loaded) return;
    setValue(castkaDoPole(order.price_montage));
    setLoaded(true);
  }, [order, loaded]);

  // Stejné parsování jako server (čárka i tečka, nejvýš 2 desetinná místa).
  const halere = castkaHalere(value);
  const amount = halere === null ? 0 : halere / 100;

  async function save(andSend: boolean) {
    if (!order || busy) return;
    // Hláška u pole, ne toast — „0" ani nesmysl k nacenění neprojde.
    if (!value.trim() || halere === 0) {
      setChyba("Zadej cenu své práce — víc než 0 Kč.");
      return;
    }
    if (halere === null) {
      setChyba("Zadej částku, např. 3400 nebo 3400,50 (nejvýš 2 desetinná místa).");
      return;
    }
    setBusy(true);
    try {
      await api(`/api/orders/${orderId}`, {
        method: "PATCH",
        body: { price_montage: value, expected_updated_at: order.updated_at },
      });
      await invalidate(orderId);

      if (andSend) {
        const fresh = await api<{ order: { updated_at: string; phase: string } }>(
          `/api/orders/${orderId}`,
        ).then((r) => r.order);
        await api(`/api/orders/${orderId}/phase`, {
          method: "POST",
          body: { to: "k_naceneni", expected: fresh.phase },
        });
        await invalidate(orderId);
        toast("Odesláno k nacenění");
      } else {
        toast("Cena práce uložená");
      }
      navigate(`/zakazky/${orderId}`);
    } catch (err) {
      if (isConflict(err)) {
        toast("Zakázku mezitím někdo změnil. Načítám znovu.");
        void detail.refetch();
        setLoaded(false);
      } else {
        toast(err instanceof Error ? err.message : "Cenu se nepodařilo uložit.");
      }
      setBusy(false);
    }
  }

  const blockingLeft = (detail.data?.blocking ?? []).filter((b) => b !== "Cena práce");

  return (
    <TechDetailFramed
      back={`/zakazky/${orderId}`}
      backLabel="Zakázka"
      footer={
        <>
          <Button variant="secondary" className="btn-narrow" onClick={() => void save(false)} disabled={busy}>
            Uložit
          </Button>
          <Button variant="primary" onClick={() => void save(true)} disabled={busy}>
            {busy ? "Odesílám…" : "Odeslat k nacenění"}
          </Button>
        </>
      }
    >
      {!order && <Spinner />}
      {order && (
        <>
          <p className="queue-title" style={{ marginTop: 4 }}>
            Poslední krok
          </p>
          <h1 className="t-title" style={{ margin: "2px 0 0" }}>
            Cena práce
          </h1>
          <p className="muted t-body-s" style={{ margin: 0 }}>
            Kolik si účtuješ za montáž. Do ceny pro zákazníka ji promítne kancelář.
          </p>

          <div className="card card-pad">
            <input
              className="amount-input"
              inputMode="decimal"
              autoComplete="off"
              value={value}
              autoFocus
              aria-label="Cena práce v korunách"
              aria-invalid={chyba ? true : undefined}
              aria-describedby={chyba ? "cena-prace-chyba" : undefined}
              placeholder="0"
              onChange={(e) => {
                setValue(jenCastka(e.target.value));
                setChyba("");
              }}
            />
            {chyba ? (
              <p id="cena-prace-chyba" className="field-msg field-msg-error" role="alert" style={{ textAlign: "center" }}>
                {chyba}
              </p>
            ) : (
              <p className="muted t-body-s" style={{ textAlign: "center", margin: 0 }}>
                {amount > 0 ? money(value) : `sazba ${HOURLY_RATE} Kč/h`}
              </p>
            )}
          </div>

          <div className="preset-grid">
            {PRESETS.map((p) => {
              const total = String(p.hours * HOURLY_RATE);
              return (
                <button
                  key={p.label}
                  type="button"
                  className={`preset ${value === total ? "preset-active" : ""}`}
                  onClick={() => {
                    setValue(total);
                    setChyba("");
                  }}
                >
                  <span className="preset-label">{p.label}</span>
                  <span className="preset-value">{money(total)}</span>
                </button>
              );
            })}
          </div>

          {blockingLeft.length > 0 && (
            <div className="warn-bar">
              <span aria-hidden="true">●</span>
              <span>
                K odeslání ještě chybí:
                <ul className="blocking-list">
                  {blockingLeft.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </span>
            </div>
          )}
        </>
      )}
    </TechDetailFramed>
  );
}
