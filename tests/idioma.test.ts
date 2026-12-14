import { describe, expect, it } from "vitest";
import { bloqueIdioma, esIdioma } from "@/lib/idiomas";

describe("idioma de la IA por cuenta", () => {
  it("admite solo los 7 idiomas", () => {
    for (const i of ["es", "ca", "en", "fr", "de", "pt", "it"]) expect(esIdioma(i)).toBe(true);
    expect(esIdioma("nl")).toBe(false);
    expect(esIdioma(null)).toBe(false);
  });

  it("sin elegir, la IA va en espanol y puede adaptarse", () => {
    const b = bloqueIdioma(null, true);
    expect(b).toContain("idioma principal es el español");
    expect(b).toContain("en SU idioma");
  });

  it("con adaptar apagado, siempre en el idioma principal", () => {
    const b = bloqueIdioma("en", false);
    expect(b).toContain("idioma principal es el inglés");
    expect(b).toContain("SIEMPRE en inglés");
    expect(b).not.toContain("en SU idioma");
  });
});
