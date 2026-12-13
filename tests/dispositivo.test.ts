import { describe, expect, it } from "vitest";
import { crearCookieDispositivo, leerCookieDispositivo, nuevoDispositivo } from "@/lib/dispositivo";

const SECRETO = "s".repeat(32);

describe("dispositivo de confianza", () => {
  it("la cookie vale para su usuario y dentro de plazo", async () => {
    const d = nuevoDispositivo("u1", 1_000);
    const c = await crearCookieDispositivo(d, SECRETO);
    expect(await leerCookieDispositivo(c, "u1", 2_000, SECRETO)).toEqual(d);
  });
  it("no vale para otro usuario, caducada, con otra clave o manipulada", async () => {
    const d = nuevoDispositivo("u1", 1_000);
    const c = await crearCookieDispositivo(d, SECRETO);
    expect(await leerCookieDispositivo(c, "u2", 2_000, SECRETO)).toBeNull();
    expect(await leerCookieDispositivo(c, "u1", d.e + 1, SECRETO)).toBeNull();
    expect(await leerCookieDispositivo(c, "u1", 2_000, "otra".repeat(8))).toBeNull();
    const [cuerpo, firma] = c.split(".");
    const otro = btoa(JSON.stringify({ ...d, u: "u2" })).replace(/=+$/, "");
    expect(await leerCookieDispositivo(`${otro}.${firma}`, "u2", 2_000, SECRETO)).toBeNull();
    expect(await leerCookieDispositivo(`${cuerpo}.x${firma.slice(1)}`, "u1", 2_000, SECRETO)).toBeNull();
    expect(await leerCookieDispositivo(undefined, "u1", 2_000, SECRETO)).toBeNull();
  });
  it("dura 30 dias", () => {
    const d = nuevoDispositivo("u1", 0);
    expect(d.e).toBe(30 * 24 * 3600 * 1000);
  });
});
