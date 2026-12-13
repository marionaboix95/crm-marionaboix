import { describe, expect, it } from "vitest";
import {
  adicionalesSinPlaza,
  capacidadCuentas,
  clasificarLinea,
  cuotaMensual,
  respuestasDeExtras,
} from "../src/lib/multicuenta-reglas";

describe("varias cuentas por plan", () => {
  it("Basico y Pro incluyen 1 cuenta y Premium 3", () => {
    expect(capacidadCuentas("basico", 0, 1)).toMatchObject({ incluidas: 1, total: 1, hayHueco: false });
    expect(capacidadCuentas("pro", 0, 1).hayHueco).toBe(false);
    expect(capacidadCuentas("premium", 0, 2)).toMatchObject({ incluidas: 3, hayHueco: true });
    expect(capacidadCuentas("premium", 0, 3).hayHueco).toBe(false);
  });

  it("las cuentas extra suman plazas y respuestas, con un maximo de 5", () => {
    expect(capacidadCuentas("basico", 2, 2)).toMatchObject({ total: 3, hayHueco: true, puedeComprarExtra: true });
    expect(capacidadCuentas("basico", 5, 6).puedeComprarExtra).toBe(false);
    expect(respuestasDeExtras(2)).toBe(2000);
    expect(respuestasDeExtras(-1)).toBe(0);
  });

  it("si sobran cuentas, la mas nueva se queda sin plaza", () => {
    expect([...adicionalesSinPlaza(["a", "b", "c"], 3)]).toEqual(["c"]);
    expect(adicionalesSinPlaza(["a"], 2).size).toBe(0);
    expect([...adicionalesSinPlaza(["a", "b"], 1)]).toEqual(["a", "b"]);
  });
});

describe("cuota mensual (MRR)", () => {
  const base = { plan: "pro", periodo: "mensual", cuentasExtra: 0, acompanamiento: false, cortesia: false, estadoPago: "activa" };
  it("plan + cuentas extra", () => {
    expect(cuotaMensual(base)).toBe(247);
    expect(cuotaMensual({ ...base, cuentasExtra: 2 })).toBe(247 + 194);
  });
  it("el anual se reparte en 12 meses (se pagan 10)", () => {
    expect(cuotaMensual({ ...base, periodo: "anual" })).toBeCloseTo((247 * 10) / 12, 2);
  });
  it("prueba, cortesia y cancelada no cuentan", () => {
    expect(cuotaMensual({ ...base, estadoPago: "prueba" })).toBe(0);
    expect(cuotaMensual({ ...base, cortesia: true })).toBe(0);
    expect(cuotaMensual({ ...base, estadoPago: "cancelada" })).toBe(0);
  });
});

describe("tipo de cada cobro", () => {
  it("por el precio de la linea", () => {
    expect(clasificarLinea({ metaPrecio: { plan: "premium", tipo: "anual" } })).toBe("plan");
    expect(clasificarLinea({ metaPrecio: { plan: "cuenta_extra" } })).toBe("cuenta_extra");
    expect(clasificarLinea({ metaPrecio: { plan: "acompanamiento" } })).toBe("acompanamiento");
  });
  it("pagos unicos, por la factura", () => {
    expect(clasificarLinea({}, { tipo: "recarga_respuestas" })).toBe("recarga_respuestas");
    expect(clasificarLinea({}, { tipo: "recarga_respuestas_auto" })).toBe("recarga_respuestas");
    expect(clasificarLinea({}, { tipo: "recarga_analisis" })).toBe("analisis_extra");
    expect(clasificarLinea({}, null)).toBe("otro");
  });
});
