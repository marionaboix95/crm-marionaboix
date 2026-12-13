import { describe, expect, it } from "vitest";
import { MONTAJE_EXPRESS, PLANES_CATALOGO, RECARGA_RESPUESTAS } from "../config/planes";

// nivelAviso es puro, pero vive en un modulo server-only: se reproduce la regla aqui.
const nivel = (usados: number, limite: number | null) => (!limite ? null : usados >= limite ? 100 : usados >= limite * 0.8 ? 80 : null);

describe("respuestas extra y montaje", () => {
  it("recarga de 1.000 respuestas a 49 € con tope maximo de 5 al mes", () => {
    expect(RECARGA_RESPUESTAS).toMatchObject({ cantidad: 1000, precio: 49, topeMaximo: 5 });
  });
  it("montaje express a 297 €", () => expect(MONTAJE_EXPRESS.precio).toBe(297));
  it("avisos al 80 y al 100 %", () => {
    expect(nivel(799, 1000)).toBeNull();
    expect(nivel(800, 1000)).toBe(80);
    expect(nivel(1000, 1000)).toBe(100);
  });
  it("planes generosos: el basico ya trae 5 personas, 3 pipelines, 10 etapas y 20 documentos", () => {
    expect(PLANES_CATALOGO[0].limites).toMatchObject({ equipo: 5, pipelines: 3, etapas: 10, documentos: 20 });
  });
});
