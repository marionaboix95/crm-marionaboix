import { describe, expect, it } from "vitest";
import { buscarRef, conRef, esEnlaceAgenda, generarRef, marcarEnlacesAgenda } from "@/lib/seguimiento-reglas";
import { aCentimos, leerVentaGenerica, leerVentaGhl, leerVentaHotmart, leerVentaStripe } from "@/lib/ventas-reglas";
import { BASE, elegirVariante, porcentajeBase, validarReparto } from "@/lib/variantes-reglas";
import { EMBUDO_VACIO, diagnosticar, pct, tasaIa, variacion, variacionPuntos } from "@/lib/metricas-reglas";
import { leerCitaGhl } from "@/lib/citas-ghl";
import { leerAvisoCalendly } from "@/lib/calendarios-reglas";

describe("enlace de agenda con codigo", () => {
  it("genera codigos de 8 caracteres sin letras ambiguas", () => {
    for (let i = 0; i < 50; i++) expect(generarRef()).toMatch(/^[a-hj-np-z2-9]{8}$/);
  });

  it("marca el enlace del cerebro y los calendarios conocidos, no otros", () => {
    const enlaces = ["https://marionaboix.com/agenda"];
    expect(esEnlaceAgenda("https://www.marionaboix.com/agenda/", enlaces)).toBe(true);
    expect(esEnlaceAgenda("https://calendly.com/mariona/30min", [])).toBe(true);
    expect(esEnlaceAgenda("https://api.leadconnectorhq.com/widget/booking/abc", [])).toBe(true);
    expect(esEnlaceAgenda("https://marionaboix.com/blog", enlaces)).toBe(false);
    expect(esEnlaceAgenda("https://youtube.com/watch?v=1", enlaces)).toBe(false);
  });

  it("anade utm_content sin romper la frase ni otros parametros", () => {
    const { texto, habiaEnlace } = marcarEnlacesAgenda(
      "Aqui lo tienes: https://calendly.com/m/30?month=2026-12. Y mi web https://marionaboix.com",
      "abcd2345",
      []
    );
    expect(habiaEnlace).toBe(true);
    expect(texto).toContain("https://calendly.com/m/30?month=2026-12&utm_content=sv_abcd2345.");
    expect(texto).toContain("https://marionaboix.com");
    expect(texto).not.toContain("marionaboix.com/?utm");
    expect(conRef("https://x.com/a?utm_content=viejo", "abcd2345")).toBe("https://x.com/a?utm_content=sv_abcd2345");
  });

  it("encuentra el codigo en cualquier parte del aviso", () => {
    expect(buscarRef({ a: { tracking: { utm_content: "sv_abcd2345" } } })).toBe("abcd2345");
    expect(buscarRef({ url: "https://site.com/agenda?utm_content=sv_ABCD2345&x=1" })).toBe("abcd2345");
    expect(buscarRef({ nada: "sv_corto" })).toBe("");
  });

  it("Calendly y GoHighLevel devuelven el codigo con la cita", () => {
    const cal = leerAvisoCalendly({
      event: "invitee.created",
      payload: {
        uri: "https://api.calendly.com/x/inv1",
        email: "a@b.com",
        name: "Ana",
        tracking: { utm_content: "sv_abcd2345" },
        scheduled_event: { start_time: "2026-12-20T10:00:00Z", name: "Llamada" },
      },
    });
    expect(cal?.ref).toBe("abcd2345");
    const ghl = leerCitaGhl({
      contact_id: "c1",
      email: "a@b.com",
      contact: { attributionSource: { url: "https://marionaboix.com/agenda?utm_content=sv_abcd2345" } },
      calendar: { startTime: "2026-12-20T10:00:00Z", appointmentId: "ap1" },
    });
    expect(ghl?.ref).toBe("abcd2345");
  });
});

describe("avisos de venta", () => {
  it("convierte importes en centimos", () => {
    expect(aCentimos("1.497,00")).toBe(149700);
    expect(aCentimos("1,497.50")).toBe(149750);
    expect(aCentimos(97)).toBe(9700);
    expect(aCentimos("gratis")).toBe(0);
  });

  it("Hotmart: compra aprobada y reembolso", () => {
    const base = {
      data: {
        product: { name: "Social Leader" },
        buyer: { email: "Ana@Mail.com", name: "Ana", checkout_phone: "600112233" },
        purchase: { transaction: "HP123", price: { value: 1497, currency_value: "EUR" }, approved_date: 1765800000000, origin: { sck: "sv_abcd2345" } },
      },
    };
    const v = leerVentaHotmart({ event: "PURCHASE_APPROVED", ...base });
    expect(v).toMatchObject({ externalId: "HP123", importe: 149700, email: "ana@mail.com", estado: "pagada", ref: "abcd2345" });
    expect(leerVentaHotmart({ event: "PURCHASE_REFUNDED", ...base })?.estado).toBe("reembolsada");
    expect(leerVentaHotmart({ event: "PURCHASE_OUT_OF_SHOPPING_CART", ...base })).toBeNull();
  });

  it("Stripe: pago unico, factura y suscripcion sin duplicar", () => {
    const pago = leerVentaStripe({
      type: "checkout.session.completed",
      data: { object: { id: "cs_1", mode: "payment", payment_status: "paid", payment_intent: "pi_1", amount_total: 99700, currency: "eur", customer_details: { email: "a@b.com" } } },
    });
    expect(pago).toMatchObject({ externalId: "pi_1", importe: 99700, moneda: "EUR" });
    expect(leerVentaStripe({ type: "checkout.session.completed", data: { object: { mode: "subscription", payment_status: "paid" } } })).toBeNull();
    expect(leerVentaStripe({ type: "invoice.paid", data: { object: { id: "in_1", amount_paid: 29700, currency: "eur", customer_email: "a@b.com" } } })?.importe).toBe(29700);
    expect(leerVentaStripe({ type: "customer.created", data: { object: {} } })).toBeNull();
  });

  it("GoHighLevel y webhook generico", () => {
    const g = leerVentaGhl({ email: "a@b.com", phone: "+34600", customData: { importe: "1.497" }, contact_id: "c1" });
    expect(g?.importe).toBe(149700);
    expect(leerVentaGhl({ email: "a@b.com" })).toBeNull();
    expect(leerVentaGenerica({ email: "a@b.com", importe: 50, id: "v1" })?.externalId).toBe("v1");
    expect(leerVentaGenerica({ importe: 50 })).toBeNull();
  });
});

describe("test A/B", () => {
  const vs = [
    { id: "a", porcentaje: 30, activa: true },
    { id: "b", porcentaje: 20, activa: false },
  ];
  it("la base se queda el resto y al menos el 10 %", () => {
    expect(porcentajeBase(vs)).toBe(70);
    expect(validarReparto([...vs, { id: "c", porcentaje: 65, activa: true }])).toMatch(/base/);
    expect(validarReparto(vs)).toBeNull();
  });
  it("reparte segun la tirada", () => {
    expect(elegirVariante(vs, () => 0.1)).toBe("a");
    expect(elegirVariante(vs, () => 0.5)).toBe(BASE);
  });
});

describe("metricas y diagnostico", () => {
  it("tasas y variaciones", () => {
    const e = { ...EMBUDO_VACIO, entraron: 200, respondieron: 50, agendados: 4 };
    expect(tasaIa(e)).toBe(8);
    expect(pct(1, 0)).toBeNull();
    expect(variacion(120, 100)).toBe(20);
    expect(variacionPuntos(8.3, 4.8)).toBe(3.5);
  });
  it("con pocos datos no saca conclusiones", () => {
    expect(diagnosticar({ ...EMBUDO_VACIO, entraron: 5 }, "todos")[0].nivel).toBe("pocos_datos");
  });
  it("señala el paso donde se pierden", () => {
    const d = diagnosticar({ ...EMBUDO_VACIO, entraron: 300, respondieron: 30, seQuedan: 20, propuesta: 2, agendados: 1 }, "outbound");
    expect(d.map((x) => x.titulo)).toContain("Pocas respuestas al primer mensaje");
    expect(d.map((x) => x.titulo)).toContain("Se quedan en 1 o 2 mensajes");
  });
});
