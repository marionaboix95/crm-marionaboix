import { describe, it, expect } from "vitest";
import { PLANES, planPorId, costeEstimadoMes, inicioDeMes } from "@/lib/planes";
import { limpiarTexto } from "@/lib/cerebro";

describe("planes", () => {
  it("un plan desconocido cae en 'sin plan' (la IA no responde), nunca en ilimitado", () => {
    expect(planPorId("lo-que-sea").mensajesMes).toBe(0);
    expect(planPorId(undefined).id).toBe("sin_plan");
  });
  it("los cuatro planes elegibles tienen limite y son rentables", () => {
    const elegibles = PLANES.filter((p) => p.elegible);
    expect(elegibles.map((p) => p.id)).toEqual(["inicio", "basico", "pro", "premium"]);
    for (const p of elegibles) {
      expect(p.mensajesMes).toBeGreaterThan(0);
      // El coste estimado de IA a tope del plan no pasa del 25% del precio (modalidad mas barata).
      expect(costeEstimadoMes(p.mensajesMes!)).toBeLessThan(p.precio * 0.25);
    }
  });
  it("solo el plan interno no tiene limite y no se puede elegir", () => {
    const sinLimite = PLANES.filter((p) => p.mensajesMes === null);
    expect(sinLimite.map((p) => p.id)).toEqual(["interno"]);
    expect(sinLimite[0].elegible).toBe(false);
  });
  it("el mes empieza el dia 1 a las 00:00 UTC", () => {
    expect(inicioDeMes(new Date("2026-12-13T10:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("texto de documentos", () => {
  it("quita caracteres de control y saltos de mas", () => {
    expect(limpiarTexto("Hola\u0000 mundo  \n\n\n\nadios")).toBe("Hola mundo\n\nadios");
  });
});

import { estrategiaBase, esObjetivo } from "@/lib/estrategia";

describe("estrategia base", () => {
  it("call setting no habla de dinero; closing cualifica con la pregunta del dinero", () => {
    const cs = estrategiaBase("call_setting");
    const cl = estrategiaBase("closing");
    expect(cs).toContain("AGENDAR CALL SETTING");
    expect(cs).toContain("No hables de dinero");
    expect(cl).toContain("AGENDAR CLOSING");
    expect(cl).toContain("invertir en ti");
  });
  it("no lleva datos personales de Mariona", () => {
    const todo = estrategiaBase("call_setting") + estrategiaBase("closing");
    for (const dato of ["Mariona", "Bali", "Marta", "Social Growth", "GoodWood", "Settervia"]) {
      expect(todo).not.toContain(dato);
    }
  });
  it("solo acepta los dos objetivos", () => {
    expect(esObjetivo("closing")).toBe(true);
    expect(esObjetivo("otro")).toBe(false);
  });
});
