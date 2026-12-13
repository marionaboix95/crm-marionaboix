import { describe, expect, it } from "vitest";
import { MESES_PAGADOS_ANUAL, PLANES_CATALOGO, precioAnual } from "../config/planes";

describe("pago anual", () => {
  it("son 2 meses gratis: se pagan 10 de 12", () => {
    expect(MESES_PAGADOS_ANUAL).toBe(10);
    expect(PLANES_CATALOGO.map(precioAnual)).toEqual([970, 2470, 5970]);
  });
});
