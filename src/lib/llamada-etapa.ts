/**
 * A que llamada pertenece cada etapa del pipeline cuando la cuenta lleva a las dos
 * (call setting y closing). Las de solo closing se pintan de violeta para distinguirlas.
 */
export type LlamadaEtapa = "ambas" | "setting" | "closing";

export const LLAMADAS_ETAPA: Array<{ id: LlamadaEtapa; nombre: string; ayuda: string }> = [
  { id: "ambas", nombre: "Las dos", ayuda: "Sirve para cualquier lead" },
  { id: "setting", nombre: "Solo call setting", ayuda: "Leads que van a la llamada con el setter" },
  { id: "closing", nombre: "Solo closing", ayuda: "Leads que van directos a la llamada de venta" },
];

/** Estilo de la cabecera de la columna segun su llamada. */
export const ESTILO_LLAMADA: Record<LlamadaEtapa, { etiqueta: string | null; clases: string }> = {
  ambas: { etiqueta: null, clases: "" },
  setting: { etiqueta: "Setting", clases: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  closing: { etiqueta: "Closing", clases: "bg-violet-500/15 text-violet-700 dark:text-violet-300" },
};

export function llamadaDe(v: unknown): LlamadaEtapa {
  return v === "setting" || v === "closing" ? v : "ambas";
}

/** Filtro del pipeline y del panel: todo, o solo un camino. */
export type FiltroLlamada = "todas" | "setting" | "closing";

export function filtroLlamadaDe(v: unknown): FiltroLlamada {
  return v === "setting" || v === "closing" ? v : "todas";
}

/**
 * Una etapa entra en el filtro si es de ese camino. «Las dos» (la de por defecto) sale en
 * call setting y en closing: asi el pipeline nunca aparece vacio al cambiar de pestaña.
 */
export function etapaEnFiltro(llamada: unknown, filtro: FiltroLlamada): boolean {
  const l = llamadaDe(llamada);
  return filtro === "todas" || l === "ambas" || l === filtro;
}
