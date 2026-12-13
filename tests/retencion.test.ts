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
