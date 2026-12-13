import { describe, expect, it } from "vitest";
import { DESCUENTO_TRIMESTRAL, MESES_PAGADOS_ANUAL, PLANES_CATALOGO, precioAnual, precioTrimestral } from "../config/planes";

describe("pago anual y trimestral", () => {
  it("anual: son 2 meses gratis, se pagan 10 de 12", () => {
    expect(MESES_PAGADOS_ANUAL).toBe(10);
    expect(PLANES_CATALOGO.map(precioAnual)).toEqual([470, 970, 2470, 5970]);
  });
  it("trimestral: 3 meses con un 10 % menos, redondeado a euros", () => {
    expect(DESCUENTO_TRIMESTRAL).toBe(10);
    expect(PLANES_CATALOGO.map(precioTrimestral)).toEqual([127, 262, 667, 1612]);
  });
  it("el trimestral sale mejor que el mensual y peor que el anual (cada mes)", () => {
    for (const p of PLANES_CATALOGO) {
      const mesTrimestral = precioTrimestral(p) / 3;
      expect(mesTrimestral).toBeLessThan(p.precio);
      expect(mesTrimestral).toBeGreaterThan(precioAnual(p) / 12);
    }
  });
});
