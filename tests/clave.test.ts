import { describe, it, expect } from "vitest";
import { validarClave } from "@/lib/clave";

describe("reglas de contrasena", () => {
  it("exige 12 caracteres", () => {
    expect(validarClave("corta1!")).not.toBeNull();
    expect(validarClave("Una-Clave-Larga-9")).toBeNull();
  });
  it("no deja usar el correo dentro", () => {
    expect(validarClave("mariona-2026-segura", "mariona@ejemplo.com")).not.toBeNull();
  });
  it("rechaza las faciles", () => {
    expect(validarClave("aaaaaaaaaaaaaa")).not.toBeNull();
    expect(validarClave("123456789012")).not.toBeNull();
  });
});
