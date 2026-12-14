export const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);
export const porc = (n: number | null) => (n === null ? "—" : `${String(n).replace(".", ",")} %`);
export const dinero = (centimos: number, moneda = "EUR") =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda || "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(centimos / 100);

/** «+12 % vs anterior» / «-3 pts vs anterior» con su color. */
export function cambio(v: number | null, unidad: "%" | "pts" = "%"): { texto: string; clase: string } | null {
  if (v === null) return null;
  const signo = v > 0 ? "+" : "";
  return {
    texto: `${signo}${String(v).replace(".", ",")}${unidad === "%" ? " %" : " pts"} vs anterior`,
    clase: v > 0 ? "text-emerald-600 dark:text-emerald-400" : v < 0 ? "text-rose-600 dark:text-rose-400" : "text-muted-foreground",
  };
}
