export const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);
export const porc = (n: number | null) => (n === null ? "—" : `${String(n).replace(".", ",")} %`);
export const dinero = (centimos: number, moneda = "EUR") =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda || "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(centimos / 100);

export interface CambioVista {
  texto: string;
  clase: string;
  /** "sube" | "baja" | "igual": decide la flecha. */
  direccion: "sube" | "baja" | "igual";
}

/**
 * «+12 % vs anterior» / «-3 pts vs anterior» con su color y su flecha.
 * mejorSiBaja: para metricas donde bajar es bueno (minutos de respuesta, dias hasta agendar,
 * no presentados): la flecha sigue el numero, pero el color dice si es bueno o malo.
 */
export function cambio(v: number | null, unidad: "%" | "pts" | "min" | "días" = "%", mejorSiBaja = false): CambioVista | null {
  if (v === null || !Number.isFinite(v)) return null;
  const signo = v > 0 ? "+" : "";
  const u = unidad === "%" ? " %" : ` ${unidad}`;
  const bueno = mejorSiBaja ? v < 0 : v > 0;
  const malo = mejorSiBaja ? v > 0 : v < 0;
  return {
    texto: `${signo}${String(v).replace(".", ",")}${u} vs anterior`,
    clase: bueno ? "text-emerald-600 dark:text-emerald-400" : malo ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground",
    direccion: v > 0 ? "sube" : v < 0 ? "baja" : "igual",
  };
}
