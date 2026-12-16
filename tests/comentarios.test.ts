import { describe, expect, it } from "vitest";
import { coincide, dentroDePlazo, leerPalabras, mensajePrivado } from "../src/lib/comentarios-reglas";

describe("comentario a mensaje privado", () => {
  it("lee palabras clave sin acentos ni mayusculas", () => {
    expect(leerPalabras("INFO, Guía ,\n  precio")).toEqual(["info", "guia", "precio"]);
  });
  it("coincide por palabra completa; sin palabras, vale cualquiera", () => {
    expect(coincide("Quiero INFO porfa 🙏", ["info"])).toBe(true);
    expect(coincide("informacion", ["info"])).toBe(false);
    expect(coincide("me pasas la guía?", ["guia"])).toBe(true);
    expect(coincide("lo que sea", [])).toBe(true);
  });
  it("personaliza el mensaje con el nombre", () => {
    expect(mensajePrivado("Hola{nombre}! Te paso la guía", "Laura Gómez")).toBe("Hola Laura! Te paso la guía");
    expect(mensajePrivado("", null)).toContain("¡Hola! Gracias por tu comentario");
  });
  it("respeta los 7 dias de Meta", () => {
    const ahora = new Date("2026-12-14T12:00:00Z");
    expect(dentroDePlazo("2026-12-10T12:00:00Z", ahora)).toBe(true);
    expect(dentroDePlazo("2026-12-01T12:00:00Z", ahora)).toBe(false);
  });
});

describe("enlace del documento de una palabra clave", () => {
  it("solo acepta https sin espacios y de largo razonable", async () => {
    const { enlaceDocumentoValido } = await import("../src/lib/comentarios-reglas");
    expect(enlaceDocumentoValido(" https://drive.google.com/x ")).toBe("https://drive.google.com/x");
    expect(enlaceDocumentoValido("http://ejemplo.com")).toBeNull();
    expect(enlaceDocumentoValido("javascript:alert(1)")).toBeNull();
    expect(enlaceDocumentoValido("https://a.com/x y")).toBeNull();
    expect(enlaceDocumentoValido("https://a.com/\u0000")).toBeNull();
    expect(enlaceDocumentoValido("https://a.com/" + "x".repeat(600))).toBeNull();
  });
});
