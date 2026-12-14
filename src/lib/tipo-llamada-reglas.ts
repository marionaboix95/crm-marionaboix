/**
 * Reglas sin base ni red para saber de que llamada es cada cita (se prueban en tests/).
 */

export type LlamadaCalendario = "setting" | "closing" | "ignorar";
export type ObjetivoCuenta = "call_setting" | "closing" | "ambos";

/**
 * Tipo de una cita: lo que la cuenta marco para su calendario (por id o por nombre) y, si no
 * marco nada, el objetivo de la cuenta cuando solo tiene uno. Con los dos objetivos y el
 * calendario sin marcar devuelve null («sin clasificar»).
 */
export function tipoDeCalendario(
  cita: { calendarioId?: string | null; calendario?: string | null },
  mapa: Map<string, LlamadaCalendario>,
  objetivo: ObjetivoCuenta
): LlamadaCalendario | null {
  const porId = cita.calendarioId ? mapa.get(cita.calendarioId) : undefined;
  if (porId) return porId;
  const porNombre = cita.calendario ? mapa.get(cita.calendario) : undefined;
  if (porNombre) return porNombre;
  if (objetivo === "call_setting") return "setting";
  if (objetivo === "closing") return "closing";
  return null;
}

/** Para SQL: claves marcadas de cada tipo (id o nombre). */
export function clavesDe(mapa: Map<string, LlamadaCalendario>, tipo: LlamadaCalendario): string[] {
  return [...mapa.entries()].filter(([, v]) => v === tipo).map(([k]) => k);
}
