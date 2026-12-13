import { describe, expect, it } from "vitest";
import { PLANES_CATALOGO, RECARGA_ANALISIS } from "../config/planes";
import { estrategiaBase } from "../src/lib/estrategia";
import { anonimizar, ErrorAnalisis, leerRespuesta } from "../src/lib/analisis-texto";

describe("analisis de conversaciones", () => {
  it("cada plan incluye mas analisis y objetivos que el anterior o igual", () => {
    const [inicio, basico, pro, premium] = PLANES_CATALOGO;
    expect(inicio.limites.analisisMes).toBe(0); // Inicio: sin analisis incluidos (se compran a 10 €)
    expect(inicio.limites.objetivos).toBe(1);
    expect(basico.limites.analisisMes).toBe(1);
    expect(pro.limites.analisisMes).toBe(3);
    expect(premium.limites.analisisMes).toBe(10);
    expect(basico.limites.objetivos).toBe(1);
    expect(pro.limites.objetivos).toBe(2);
    expect(premium.limites.objetivos).toBe(2);
    expect(RECARGA_ANALISIS.precio).toBe(10);
  });

  it("quita datos personales antes de mandarlos a la IA", () => {
    const t = anonimizar("Escribeme a ana.lopez@gmail.com o al +34 612 345 678, soy @ana.coach, mira https://x.com/a");
    expect(t).not.toMatch(/ana\.lopez|612|@ana\.coach|https/);
    expect(t).toContain("[email]");
    expect(t).toContain("[telefono]");
  });

  it("acepta un resultado valido y rechaza uno vacio sin gastar credito", () => {
    const r = leerRespuesta(JSON.stringify({ comoHablas: "Hablas cercano, de tu, con frases cortas y alguna pregunta al final.", expresiones: ["a ver", 3], preguntas: [], objeciones: ["no tengo tiempo"] }));
    expect(r.expresiones).toEqual(["a ver"]);
    expect(r.objeciones).toHaveLength(1);
    expect(() => leerRespuesta("no es json")).toThrow(ErrorAnalisis);
    expect(() => leerRespuesta(JSON.stringify({ comoHablas: "corto" }))).toThrow(ErrorAnalisis);
  });
});

describe("objetivo de la llamada", () => {
  it("con los dos objetivos incluye las reglas y los dos enlaces", () => {
    const p = estrategiaBase("ambos", { reglas: "Si factura mas de 3.000 euros, a venta", enlaceSetting: "https://a.com/s", enlaceClosing: "https://a.com/c" });
    expect(p).toContain("Si factura mas de 3.000 euros, a venta");
    expect(p).toContain("https://a.com/s");
    expect(p).toContain("https://a.com/c");
  });
  it("con call setting no menciona el enlace de venta", () => {
    const p = estrategiaBase("call_setting", { enlaceSetting: "https://a.com/s", enlaceClosing: "https://a.com/c" });
    expect(p).toContain("https://a.com/s");
    expect(p).not.toContain("https://a.com/c");
  });
});
