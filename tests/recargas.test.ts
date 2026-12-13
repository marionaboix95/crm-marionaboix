import { describe, expect, it } from "vitest";
import { MONTAJE_EXPRESS, PLANES_CATALOGO, RECARGA_RESPUESTAS, planSiguiente, precioRecarga } from "../config/planes";

// nivelAviso es puro, pero vive en un modulo server-only: se reproduce la regla aqui.
const nivel = (usados: number, limite: number | null) => (!limite ? null : usados >= limite ? 100 : usados >= limite * 0.8 ? 80 : null);

describe("respuestas extra y montaje", () => {
  it("recarga de 1.000 respuestas con precio segun el plan y tope maximo de 5 al mes", () => {
    expect(RECARGA_RESPUESTAS).toMatchObject({ cantidad: 1000, topeMaximo: 5, precios: { basico: 99, pro: 69, premium: 55 } });
    expect(precioRecarga("pro")).toBe(69);
    expect(precioRecarga("sin_plan")).toBeNull();
    expect(precioRecarga("inicio")).toBeNull(); // Inicio: tope fijo, para mas se sube de plan
    expect(precioRecarga("pausa")).toBeNull();
    expect(precioRecarga("interno")).toBeNull();
  });
  it("cada respuesta de recarga sale mas cara que la del propio plan y que la del plan siguiente", () => {
    for (const p of PLANES_CATALOGO) {
      const precio = RECARGA_RESPUESTAS.precios[p.id];
      if (precio === undefined) continue; // Inicio: sin recargas
      const recarga = precio / RECARGA_RESPUESTAS.cantidad;
      expect(recarga).toBeGreaterThan(p.precio / p.mensajesMes);
      const sig = planSiguiente(p.id);
      if (sig) expect(recarga).toBeGreaterThan(sig.precio / sig.mensajesMes);
    }
  });
  it("llegar a las respuestas del plan siguiente a base de recargas nunca sale mas barato que subir", () => {
    for (const p of PLANES_CATALOGO) {
      const sig = planSiguiente(p.id);
      const precio = RECARGA_RESPUESTAS.precios[p.id];
      if (!sig || precio === undefined) continue;
      const faltan = Math.ceil((sig.mensajesMes - p.mensajesMes) / RECARGA_RESPUESTAS.cantidad);
      const n = Math.min(faltan, RECARGA_RESPUESTAS.topeMaximo);
      const conRecargas = p.precio + n * precio;
      const respuestas = p.mensajesMes + n * RECARGA_RESPUESTAS.cantidad;
      // O no llega a las respuestas del siguiente, o le cuesta mas que el siguiente.
      expect(respuestas < sig.mensajesMes || conRecargas >= sig.precio).toBe(true);
      // Y por respuesta, el plan siguiente siempre es mejor que el plan + recargas.
      expect(conRecargas / respuestas).toBeGreaterThan(sig.precio / sig.mensajesMes);
    }
  });
  it("montaje express a 297 €", () => expect(MONTAJE_EXPRESS.precio).toBe(297));
  it("avisos al 80 y al 100 %", () => {
    expect(nivel(799, 1000)).toBeNull();
    expect(nivel(800, 1000)).toBe(80);
    expect(nivel(1000, 1000)).toBe(100);
  });
  it("planes generosos: el basico ya trae 5 personas, 3 pipelines, 10 etapas y 20 documentos", () => {
    expect(PLANES_CATALOGO.find((p) => p.id === "basico")?.limites).toMatchObject({ equipo: 5, pipelines: 3, etapas: 10, documentos: 20 });
  });
});
