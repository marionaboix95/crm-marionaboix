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
