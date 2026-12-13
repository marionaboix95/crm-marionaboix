import { describe, expect, it } from "vitest";
import { ofertaParaBaja } from "../src/lib/retencion";
import { RETENCION } from "../config/planes";
import { planPorId } from "../src/lib/planes";

const base = { estado: "activa", periodo: "mensual" as const, pagosActivos: true, usada: false, enMarcha: false };

describe("ofertas para quedarse", () => {
  it("pausa a quien no lo usa o se va por un tiempo; descuento al resto", () => {
    expect(ofertaParaBaja({ ...base, motivo: "no_uso" })).toBe("pausa");
    expect(ofertaParaBaja({ ...base, motivo: "temporal" })).toBe("pausa");
    for (const m of ["caro", "resultados", "configurar", "otra_herramienta", "otro"]) {
      expect(ofertaParaBaja({ ...base, motivo: m })).toBe("descuento");
    }
  });

  it("en la prueba no hay pausa (aun no se ha cobrado nada): descuento", () => {
    expect(ofertaParaBaja({ ...base, estado: "prueba", motivo: "no_uso" })).toBe("descuento");
  });

  it("una sola oferta, solo en mensual y solo con pagos activos", () => {
    expect(ofertaParaBaja({ ...base, motivo: "caro", usada: true })).toBeNull();
    expect(ofertaParaBaja({ ...base, motivo: "caro", enMarcha: true })).toBeNull();
    expect(ofertaParaBaja({ ...base, motivo: "caro", periodo: "anual" })).toBeNull();
    expect(ofertaParaBaja({ ...base, motivo: "caro", pagosActivos: false })).toBeNull();
  });

  it("modo pausa: 1,99 €, 3 meses maximo y la IA sin respuestas", () => {
    expect(RETENCION).toEqual({ descuento: { porcentaje: 30, meses: 3 }, pausa: { precio: 1.99, meses: 3 } });
    const p = planPorId("pausa");
    expect(p.mensajesMes).toBe(0);
    expect(p.elegible).toBe(false);
  });
});

import { debeBorrarse, fechaDeBorrado } from "../src/lib/retencion";
import { DIAS_CONSERVAR_CANCELADAS } from "../config/planes";

describe("borrado de cuentas canceladas", () => {
  const DIA = 86_400_000;
  const fin = new Date("2027-01-01T00:00:00Z");
  const cancelada = {
    estadoPago: "cancelada",
    cortesia: false,
    plan: "pro",
    stripeSubscriptionId: "sub_1",
    suscripcionHasta: fin,
    cuentaPrincipalId: null,
  };

  it("se guardan 90 dias desde el fin del plan", () => {
    expect(DIAS_CONSERVAR_CANCELADAS).toBe(90);
    expect(fechaDeBorrado(fin, 90).toISOString()).toBe("2027-04-01T00:00:00.000Z");
    expect(debeBorrarse(cancelada, 90, new Date(fin.getTime() + 89 * DIA))).toBe(false);
    expect(debeBorrarse(cancelada, 90, new Date(fin.getTime() + 90 * DIA))).toBe(true);
  });

  it("si vuelve (ya no esta cancelada) no se borra nunca", () => {
    for (const estadoPago of ["prueba", "activa", "impago", "pausada", "sin_suscripcion"]) {
      expect(debeBorrarse({ ...cancelada, estadoPago }, 90, new Date(fin.getTime() + 400 * DIA))).toBe(false);
    }
  });

  it("nunca borra regaladas, la interna, cuentas adicionales sueltas ni cancelaciones sin Stripe", () => {
    const tarde = new Date(fin.getTime() + 400 * DIA);
    expect(debeBorrarse({ ...cancelada, cortesia: true }, 90, tarde)).toBe(false);
    expect(debeBorrarse({ ...cancelada, plan: "interno" }, 90, tarde)).toBe(false);
    expect(debeBorrarse({ ...cancelada, cuentaPrincipalId: "otra" }, 90, tarde)).toBe(false);
    expect(debeBorrarse({ ...cancelada, stripeSubscriptionId: null }, 90, tarde)).toBe(false);
    expect(debeBorrarse({ ...cancelada, suscripcionHasta: null }, 90, tarde)).toBe(false);
  });
});
