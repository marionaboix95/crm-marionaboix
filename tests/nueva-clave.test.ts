import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// /api/auth/nueva-clave cambia la contrasena con la clave de servicio y sin pedir la
// actual. Solo puede servir a quien tiene una contrasena temporal pendiente: si no,
// una sesion robada cambia la contrasena y deja fuera a su duena.
describe("nueva-clave solo con contrasena temporal pendiente", () => {
  it("rechaza a quien no tiene debeCambiarClave antes de tocar la contrasena", () => {
    const s = readFileSync(join(process.cwd(), "src/app/api/auth/nueva-clave/route.ts"), "utf8");
    const guardia = s.indexOf("if (!usuario.debeCambiarClave)");
    const cambio = s.indexOf("updateUserById");
    expect(guardia).toBeGreaterThan(-1);
    expect(cambio).toBeGreaterThan(guardia);
  });
});
