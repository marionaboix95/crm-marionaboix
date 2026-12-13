import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));

import { evaluarFacturacion, planPorId } from "@/lib/planes";
import { estadoDesdeStripe } from "@/lib/stripe";

const DIA = 86_400_000;
const ahora = new Date("2026-12-13T12:00:00Z");

describe("cobros: regla de impago", () => {
  it("da 3 dias de margen y luego pausa la IA", () => {
    const base = { plan: "pro", cortesia: false, estadoPago: "impago" };
    const r1 = evaluarFacturacion({ ...base, pagoFallidoDesde: new Date(ahora.getTime() - 1 * DIA) }, ahora);
    expect(r1.bloqueadaPorPago).toBe(false);
    expect(r1.diasParaPausa).toBe(2);
    const r3 = evaluarFacturacion({ ...base, pagoFallidoDesde: new Date(ahora.getTime() - 3 * DIA) }, ahora);
    expect(r3.bloqueadaPorPago).toBe(true);
  });

  it("las cuentas regaladas y la interna nunca se bloquean", () => {
    const vieja = new Date(ahora.getTime() - 30 * DIA);
    expect(evaluarFacturacion({ plan: "pro", cortesia: true, estadoPago: "impago", pagoFallidoDesde: vieja }, ahora).bloqueadaPorPago).toBe(false);
    expect(evaluarFacturacion({ plan: "interno", cortesia: false, estadoPago: "pausada", pagoFallidoDesde: null }, ahora).bloqueadaPorPago).toBe(false);
  });

  it("pausada y cancelada bloquean; activa y prueba no", () => {
    for (const [estado, bloquea] of [["pausada", true], ["cancelada", true], ["activa", false], ["prueba", false]] as const) {
      expect(evaluarFacturacion({ plan: "basico", cortesia: false, estadoPago: estado, pagoFallidoDesde: null }, ahora).bloqueadaPorPago).toBe(bloquea);
    }
  });
});

describe("cobros: estados de Stripe", () => {
  it("traduce el estado de la suscripcion", () => {
    expect(estadoDesdeStripe("trialing")).toBe("prueba");
    expect(estadoDesdeStripe("active")).toBe("activa");
    expect(estadoDesdeStripe("past_due")).toBe("impago");
    expect(estadoDesdeStripe("unpaid")).toBe("pausada");
    expect(estadoDesdeStripe("canceled")).toBe("cancelada");
    expect(estadoDesdeStripe("incomplete_expired")).toBe("cancelada");
  });
});

describe("planes: modalidades", () => {
  it("mismos limites, distinto precio", () => {
    const a = planPorId("pro", "autonomo");
    const b = planPorId("pro", "acompanado");
    expect(a.mensajesMes).toBe(b.mensajesMes);
    expect(b.precio).toBeGreaterThan(a.precio);
  });
});
