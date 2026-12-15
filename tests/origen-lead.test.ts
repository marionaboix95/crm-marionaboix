import { describe, expect, it } from "vitest";
import { detectarPalabra, etiquetaOrigen, tieneOrigen } from "@/lib/origen-lead-reglas";

describe("origen del lead", () => {
  it("detecta la palabra clave sin tildes ni mayúsculas", () => {
    expect(detectarPalabra("Libertad!!", ["libertad"])).toBe("LIBERTAD");
    expect(detectarPalabra("hola, quiero la GUÍA", ["guia", "libertad"])).toBe("GUIA");
    expect(detectarPalabra("libertades", ["libertad"])).toBeNull();
  });
  it("etiqueta según de dónde viene", () => {
    expect(etiquetaOrigen(["Nuevo seguidor"], "LIBERTAD")).toBe("Nuevo seguidor");
    expect(etiquetaOrigen([], "LIBERTAD")).toBe("Palabra clave: LIBERTAD");
    expect(etiquetaOrigen(["lead magnet: Guía gratis"], null)).toBe("Palabra clave: Guía gratis");
    expect(etiquetaOrigen([], null)).toBe("Mensaje directo");
    expect(tieneOrigen(["Palabra clave: X"])).toBe(true);
    expect(tieneOrigen(["simulador"])).toBe(false);
  });
});

import { enListaNoSetear } from "@/lib/origen-lead-reglas";
describe("no escribir nunca", () => {
  const lista = ["Marta Gonzalez", "Xavier", "@oleguermc", "Kiko Boix"];
  it("reconoce por nombre y por usuario", () => {
    expect(enListaNoSetear(lista, "Marta González", null)).toBe(true);
    expect(enListaNoSetear(lista, "Marta Ruiz", null)).toBe(false);
    expect(enListaNoSetear(lista, null, "@oleguermc")).toBe(true);
    expect(enListaNoSetear(lista, "xavier", "xaviervila5")).toBe(true);
    expect(enListaNoSetear(lista, "Laura", "kikoboix_oficial")).toBe(true);
  });
});

import { anadirCorrecciones, filtrarCorrecciones, TITULO_CORRECCIONES_CL, TITULO_CORRECCIONES_CS } from "@/lib/correcciones-reglas";
describe("correcciones por objetivo", () => {
  it("separa call setting y closing", () => {
    let t = "Instrucciones base";
    t = anadirCorrecciones(t, "call_setting", ["- cs1"]);
    t = anadirCorrecciones(t, "closing", ["- cl1"]);
    t = anadirCorrecciones(t, "call_setting", ["- cs2"]);
    expect(t.indexOf("- cs2")).toBeLessThan(t.indexOf(TITULO_CORRECCIONES_CL));
    const soloCs = filtrarCorrecciones(t, "call_setting");
    expect(soloCs).toContain("- cs1");
    expect(soloCs).toContain("- cs2");
    expect(soloCs).not.toContain("- cl1");
    const soloCl = filtrarCorrecciones(t, "closing");
    expect(soloCl).not.toContain(TITULO_CORRECCIONES_CS);
    expect(soloCl).toContain("- cl1");
  });
});

import { mensajeDeRegla, reglaParaComentario, reglasDesdeAntiguas } from "@/lib/comentarios-reglas";
describe("palabras clave de comentarios", () => {
  const reglas = [
    { id: "1", palabra: "INFO", mensaje: "Hola{nombre}! Te cuento", documentoUrl: null },
    { id: "2", palabra: "GUÍA", mensaje: "Aquí tienes la guía{nombre}", documentoUrl: "https://drive.google.com/x" },
  ];
  it("elige la regla de la palabra y añade el documento", () => {
    expect(reglaParaComentario("quiero la guia!!", reglas)?.id).toBe("2");
    expect(reglaParaComentario("hola", reglas)).toBeNull();
    expect(mensajeDeRegla(reglas[1], "Ana López")).toBe("Aquí tienes la guía Ana\nhttps://drive.google.com/x");
    expect(reglasDesdeAntiguas("info, quiero", "x").map((r) => r.palabra)).toEqual(["INFO", "QUIERO"]);
  });
});
