import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// /api/import recibe un array del usuario: sin tope, una sola peticion con millones
// de filas bloquea el servidor; y no debe devolver mensajes internos de la base.
describe("importar contactos", () => {
  const s = readFileSync(join(process.cwd(), "src/app/api/import/route.ts"), "utf8");

  it("limita el numero de contactos antes del bucle de inserciones", () => {
    const tope = s.indexOf("contactList.length > MAX_CONTACTOS_IMPORTACION");
    const bucle = s.indexOf("for (const");
    expect(tope).toBeGreaterThan(-1);
    expect(bucle).toBeGreaterThan(tope);
  });

  it("no devuelve error.message de la base", () => {
    expect(s).not.toMatch(/error\.message/);
  });
});
