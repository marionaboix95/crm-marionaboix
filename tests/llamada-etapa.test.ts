import { describe, expect, it } from "vitest";
import { ESTILO_LLAMADA, llamadaDe } from "@/lib/llamada-etapa";
import { estrategiaBase } from "@/lib/estrategia";

describe("etapas por llamada", () => {
  it("lo desconocido es «las dos» y solo closing y setting llevan etiqueta", () => {
    expect(llamadaDe(undefined)).toBe("ambas");
    expect(llamadaDe("otra")).toBe("ambas");
    expect(llamadaDe("closing")).toBe("closing");
    expect(ESTILO_LLAMADA.ambas.etiqueta).toBeNull();
    expect(ESTILO_LLAMADA.closing.etiqueta).toBe("Closing");
  });
  it("el closing pide objetivo con plazo, obstaculo, compromiso e inversion; las dos llevan ambos metodos", () => {
    const cl = estrategiaBase("closing");
    for (const t of ["Objetivo con cifra y plazo", "Que le frena", "Compromiso", "NUNCA cuanto"]) expect(cl).toContain(t);
    const ambos = estrategiaBase("ambos");
    expect(ambos).toContain("AGENDAR CALL SETTING");
    expect(ambos).toContain("AGENDAR CLOSING");
  });
});

import { etapaEnFiltro, filtroLlamadaDe } from "@/lib/llamada-etapa";
describe("filtro por llamada", () => {
  it("todas lo ve todo; un camino solo sus etapas", () => {
    expect(filtroLlamadaDe("x")).toBe("todas");
    expect(etapaEnFiltro("ambas", "todas")).toBe(true);
    expect(etapaEnFiltro("closing", "closing")).toBe(true);
    expect(etapaEnFiltro("ambas", "closing")).toBe(false);
    expect(etapaEnFiltro("setting", "closing")).toBe(false);
  });
});
