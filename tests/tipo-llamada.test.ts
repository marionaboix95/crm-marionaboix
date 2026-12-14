import { describe, expect, it } from "vitest";
import { clavesDe, tipoDeCalendario, type LlamadaCalendario } from "../src/lib/tipo-llamada-reglas";

const mapa = new Map<string, LlamadaCalendario>([
  ["cal_123", "closing"],
  ["Paso a Paso Personalizado (Evaluación)", "setting"],
  ["Interno", "ignorar"],
]);

describe("tipo de llamada de cada cita", () => {
  it("usa lo marcado por id antes que por nombre", () => {
    expect(tipoDeCalendario({ calendarioId: "cal_123", calendario: "Paso a Paso Personalizado (Evaluación)" }, mapa, "ambos")).toBe("closing");
  });
  it("si no hay id marcado, usa el nombre", () => {
    expect(tipoDeCalendario({ calendarioId: "otro", calendario: "Paso a Paso Personalizado (Evaluación)" }, mapa, "ambos")).toBe("setting");
  });
  it("respeta «no contar»", () => {
    expect(tipoDeCalendario({ calendario: "Interno" }, mapa, "call_setting")).toBe("ignorar");
  });
  it("sin marcar: el objetivo unico de la cuenta, o nada si tiene los dos", () => {
    expect(tipoDeCalendario({ calendario: "Nuevo" }, mapa, "call_setting")).toBe("setting");
    expect(tipoDeCalendario({ calendario: "Nuevo" }, mapa, "closing")).toBe("closing");
    expect(tipoDeCalendario({ calendario: "Nuevo" }, mapa, "ambos")).toBeNull();
  });
  it("lista las claves de cada tipo", () => {
    expect(clavesDe(mapa, "closing")).toEqual(["cal_123"]);
  });
});
