import { describe, expect, it } from "vitest";
import { ETAPAS_BASE, PLANES_CATALOGO } from "../config/planes";

const orden = (n: number | null) => (n === null ? Infinity : n);

describe("limites de los planes", () => {
  it("cada plan da al menos lo mismo que el anterior (progresivos)", () => {
    for (let i = 1; i < PLANES_CATALOGO.length; i++) {
      const a = PLANES_CATALOGO[i - 1];
      const b = PLANES_CATALOGO[i];
      expect(b.mensajesMes).toBeGreaterThan(a.mensajesMes);
      for (const k of ["equipo", "pipelines", "etapas", "documentos"] as const) {
        expect(orden(b.limites[k])).toBeGreaterThanOrEqual(orden(a.limites[k]));
      }
    }
  });

  it("el pipeline con el que nace una cuenta cabe en el plan mas pequeno", () => {
    const min = PLANES_CATALOGO[0].limites.etapas;
    expect(min === null || ETAPAS_BASE.length <= min).toBe(true);
  });

  it("las etapas base tienen la clave agendado (calendario y GoHighLevel) y una instruccion cada una", () => {
    expect(ETAPAS_BASE.some((e) => e.clave === "agendado" && e.ganada)).toBe(true);
    expect(ETAPAS_BASE.every((e) => e.instruccion.length > 10)).toBe(true);
    expect(new Set(ETAPAS_BASE.map((e) => e.clave)).size).toBe(ETAPAS_BASE.length);
  });
});
