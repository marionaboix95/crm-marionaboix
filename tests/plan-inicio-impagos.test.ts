import { describe, expect, it } from "vitest";
import { COBROS_FALLIDOS, PLANES_CATALOGO, RECARGA_RESPUESTAS, planSiguiente, precioRecarga } from "../config/planes";
import { avisoPendiente, diasDeImpago, nivelImpago, textoAviso } from "../src/lib/impagos-reglas";
import { ofertaParaBaja } from "../src/lib/retencion";
import { capacidadCuentas, cuotaMensual } from "../src/lib/multicuenta-reglas";

const D = 86_400_000;

describe("plan Inicio (14 dic 2026)", () => {
  const inicio = PLANES_CATALOGO[0];
  it("es el primero: 47 € y 400 respuestas, sin recargas ni cuentas extra", () => {
    expect(inicio).toMatchObject({ id: "inicio", precio: 47, mensajesMes: 400, extras: false });
    expect(precioRecarga("inicio")).toBeNull();
    expect(RECARGA_RESPUESTAS.precios.inicio).toBeUndefined();
    expect(planSiguiente("inicio")?.id).toBe("basico");
    expect(capacidadCuentas("inicio", 0, 1)).toMatchObject({ puedeComprarExtra: false, planSinExtras: true, hayHueco: false });
    expect(capacidadCuentas("basico", 0, 1)).toMatchObject({ puedeComprarExtra: true, planSinExtras: false });
  });
  it("cada respuesta sale mas cara cuanto mas pequeño el plan (escalera con logica)", () => {
    for (let i = 1; i < PLANES_CATALOGO.length; i++) {
      const a = PLANES_CATALOGO[i - 1];
      const b = PLANES_CATALOGO[i];
      expect(a.precio / a.mensajesMes).toBeGreaterThan(b.precio / b.mensajesMes);
    }
  });
  it("cuota mensual equivalente: mensual, trimestral y anual", () => {
    const base = { plan: "inicio", cuentasExtra: 0, acompanamiento: false, cortesia: false, estadoPago: "activa" };
    expect(cuotaMensual({ ...base, periodo: "mensual" })).toBe(47);
    expect(cuotaMensual({ ...base, periodo: "trimestral" })).toBeCloseTo(127 / 3, 2);
    expect(cuotaMensual({ ...base, periodo: "anual" })).toBeCloseTo(470 / 12, 2);
  });
});

describe("ofertas al darse de baja: el descuento va el ultimo", () => {
  const base = { estado: "activa", periodo: "mensual" as const, pagosActivos: true, usada: false, enMarcha: false };
  it("le resulta caro y hay plan inferior -> bajar de plan", () => {
    expect(ofertaParaBaja({ ...base, motivo: "caro", puedeBajar: true })).toBe("bajar");
  });
  it("le resulta caro y ya esta en el plan mas pequeño -> descuento", () => {
    expect(ofertaParaBaja({ ...base, motivo: "caro", puedeBajar: false })).toBe("descuento");
  });
  it("no lo usa -> pausa; otra herramienta -> descuento", () => {
    expect(ofertaParaBaja({ ...base, motivo: "no_uso", puedeBajar: true })).toBe("pausa");
    expect(ofertaParaBaja({ ...base, motivo: "otra_herramienta", puedeBajar: true })).toBe("descuento");
  });
  it("trimestral y anual ya llevan su descuento: sin oferta", () => {
    expect(ofertaParaBaja({ ...base, periodo: "trimestral", motivo: "caro", puedeBajar: true })).toBeNull();
    expect(ofertaParaBaja({ ...base, periodo: "anual", motivo: "caro", puedeBajar: true })).toBeNull();
  });
});

describe("cobros fallidos: avisos los dias 0, 3, 7 y 12 y baja el 14", () => {
  it("calendario", () => {
    expect(COBROS_FALLIDOS).toEqual({ avisos: [0, 3, 7, 12], diasCancelar: 14 });
    expect([0, 2, 3, 6, 7, 11, 12, 13, 14, 30].map(nivelImpago)).toEqual([0, 0, 3, 3, 7, 7, 12, 12, 14, 14]);
  });
  it("cada aviso sale una sola vez y, si el barrido falta un dia, solo el mas reciente", () => {
    expect(avisoPendiente(0, null)).toBe(0);
    expect(avisoPendiente(1, "0")).toBeNull();
    expect(avisoPendiente(3, "0")).toBe(3);
    expect(avisoPendiente(3, "3")).toBeNull();
    expect(avisoPendiente(9, "0")).toBe(7);
    expect(avisoPendiente(15, "12")).toBe(14);
    expect(avisoPendiente(20, "14")).toBeNull();
  });
  it("cuenta los dias desde el primer fallo", () => {
    const desde = new Date("2027-01-10T10:00:00Z");
    expect(diasDeImpago(desde, new Date(desde.getTime() + 3 * D + 1000))).toBe(3);
    expect(diasDeImpago(desde, new Date(desde.getTime() - D))).toBe(0);
  });
  it("cada aviso tiene asunto, texto corto, parrafos y boton", () => {
    const desde = new Date("2027-01-10T10:00:00Z");
    for (const n of [0, 3, 7, 12, 14] as const) {
      const t = textoAviso(n, desde);
      expect(t.asunto.length).toBeGreaterThan(10);
      expect(t.corto.length).toBeGreaterThan(10);
      expect(t.parrafos.length).toBeGreaterThan(0);
      expect(t.boton.length).toBeGreaterThan(3);
    }
    expect(textoAviso(12, desde).parrafos.join(" ")).toContain("24 de enero");
  });
});
