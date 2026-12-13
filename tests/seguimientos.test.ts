import { describe, expect, it } from "vitest";
import { instruccionSeguimiento, normalizarHoras, seguimientoQueToca } from "../src/lib/seguimientos-reglas";

const h = (n: number) => new Date(Date.UTC(2026, 11, 14, 10) + n * 3_600_000);
const base = { ultimoEntrante: h(0), ultimaDireccion: "out", enviados: 0, referencia: null };

describe("seguimientos automaticos", () => {
  it("limpia las horas: crecientes, de 1 a 23 y como mucho 2", () => {
    expect(normalizarHoras([22, 4, 4, 30])).toEqual([4, 22]);
    expect(normalizarHoras("x")).toEqual([4, 22]);
  });
  it("manda el 1.º a su hora y no antes", () => {
    expect(seguimientoQueToca(base, [4, 22], h(3.9))).toBeNull();
    expect(seguimientoQueToca(base, [4, 22], h(4.1))).toBe(1);
  });
  it("manda el 2.º solo si ya salio el 1.º para ese mismo mensaje", () => {
    expect(seguimientoQueToca({ ...base, enviados: 1, referencia: h(0) }, [4, 22], h(22.2))).toBe(2);
    expect(seguimientoQueToca({ ...base, enviados: 2, referencia: h(0) }, [4, 22], h(23))).toBeNull();
  });
  it("si el lead vuelve a escribir, la cuenta empieza de cero", () => {
    expect(seguimientoQueToca({ ultimoEntrante: h(10), ultimaDireccion: "out", enviados: 2, referencia: h(0) }, [4, 22], h(14.5))).toBe(1);
  });
  it("nunca fuera de la ventana de 24 h ni si el ultimo mensaje es del lead", () => {
    expect(seguimientoQueToca(base, [4, 22], h(23.6))).toBeNull();
    expect(seguimientoQueToca({ ...base, ultimaDireccion: "in" }, [4, 22], h(5))).toBeNull();
  });
  it("el ultimo seguimiento deja la puerta abierta", () => {
    expect(instruccionSeguimiento(2, 2)).toContain("ultimo seguimiento");
    expect(instruccionSeguimiento(1, 2)).not.toContain("ultimo seguimiento");
  });
});
