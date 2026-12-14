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
