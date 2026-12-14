import { describe, expect, it } from "vitest";
import { conNombre, limiteAperturas, nombreAlargado, nombreUsable, textoApertura } from "@/lib/instagram-chrome-textos";

describe("instagram desde chrome", () => {
  it("usa el nombre real, nunca un usuario raro", () => {
    expect(nombreUsable("laura garcía")).toBe("Laura");
    expect(nombreUsable("lau_92")).toBeNull();
    expect(nombreUsable("")).toBeNull();
  });
  it("sin nombre no deja huecos", () => {
    expect(conNombre("[nombre]?", null)).toBe("Hola?");
    expect(conNombre("Oye [nombre], al final has podido agendar?", null)).toBe("Oye, al final has podido agendar?");
    expect(conNombre("Hola [nombre], me podrías confirmar que no te interesa? Así podemos pasar a otra cosa.", "Ana")).toContain("pasar a otra cosa");
  });
  it("alarga el nombre como Mariona", () => {
    expect(nombreAlargado("Juan")).toBe("Juaaan");
    expect(nombreAlargado("Celia")).toBe("Celiaa");
    expect(textoApertura("Rocio", 0)).toMatch(/^Hola Rocioo\n/);
    expect(textoApertura(null)).toContain("como te llamas");
  });
  it("10, 20 y luego 30 aperturas al día", () => {
    const inicio = new Date("2026-12-15T10:00:00Z");
    expect(limiteAperturas(inicio, new Date("2026-12-18T10:00:00Z"))).toBe(10);
    expect(limiteAperturas(inicio, new Date("2026-12-23T10:00:00Z"))).toBe(20);
    expect(limiteAperturas(inicio, new Date("2027-01-10T10:00:00Z"))).toBe(30);
  });
});
