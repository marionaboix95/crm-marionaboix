import { describe, expect, it } from "vitest";
import { limitesConsulta, puntosSerie, rangoVentas } from "../src/lib/ventas-periodo";

const ahora = new Date("2026-12-13T15:00:00Z");

describe("periodos del panel de ventas", () => {
  it("este mes, del dia 1 a hoy, por dias", () => {
    const r = rangoVentas("mes", null, null, ahora);
    expect(r).toEqual({ periodo: "mes", desde: "2026-12-01", hasta: "2026-12-13", paso: "dia" });
    expect(puntosSerie(r)).toHaveLength(13);
  });
  it("ultimos 30, 60 y 90 dias incluyen hoy", () => {
    expect(rangoVentas("30", null, null, ahora).desde).toBe("2026-11-14");
    expect(rangoVentas("90", null, null, ahora)).toMatchObject({ desde: "2026-09-15", paso: "dia" });
  });
  it("6 meses va por meses", () => {
    const r = rangoVentas("180", null, null, ahora);
    expect(r.paso).toBe("mes");
    expect(puntosSerie(r)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
  });
  it("personalizado: ordena las fechas y si estan mal vuelve a este mes", () => {
    expect(rangoVentas("personalizado", "2026-12-10", "2026-12-01", ahora)).toMatchObject({ desde: "2026-12-01", hasta: "2026-12-10" });
    expect(rangoVentas("personalizado", "hola", null, ahora).periodo).toBe("mes");
    expect(rangoVentas("raro", null, null, ahora).periodo).toBe("mes");
  });
  it("el ultimo dia entra entero en la consulta", () => {
    const { hasta } = limitesConsulta(rangoVentas("personalizado", "2026-12-01", "2026-12-10", ahora));
    expect(hasta.toISOString()).toBe("2026-12-11T00:00:00.000Z");
  });
});
