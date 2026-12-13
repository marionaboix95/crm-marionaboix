/**
 * Productos que se venden (para el panel de Ventas, al estilo de la pestaña Productos de
 * Hotmart): sale de config/planes.ts, asi que un cambio de precio se ve aqui solo.
 */
import {
  ACOMPANAMIENTO,
  CUENTA_EXTRA,
  PLANES_CATALOGO,
  RECARGA_ANALISIS,
  RECARGA_RESPUESTAS,
  precioAnual,
  precioTrimestral,
} from "../../config/planes";

export interface ProductoVenta {
  id: string;
  nombre: string;
  /** Texto del precio («97 €/mes», «49 € pago único»). */
  precio: string;
  /** Grupo para ordenar: plan | extra | servicio. */
  grupo: "plan" | "extra" | "servicio";
}

const eur = (n: number) => `${n.toLocaleString("es", { useGrouping: "always" })} €`;

export function catalogoProductos(): ProductoVenta[] {
  return [
    ...PLANES_CATALOGO.flatMap((p) => [
      { id: p.id, nombre: `Plan ${p.nombre}`, precio: `${eur(p.precio)}/mes`, grupo: "plan" as const },
      { id: `${p.id}_trimestral`, nombre: `Plan ${p.nombre} · trimestral`, precio: `${eur(precioTrimestral(p))}/3 meses`, grupo: "plan" as const },
      { id: `${p.id}_anual`, nombre: `Plan ${p.nombre} · anual`, precio: `${eur(precioAnual(p))}/año`, grupo: "plan" as const },
    ]),
    { id: "cuenta_extra", nombre: "Cuenta extra", precio: `${eur(CUENTA_EXTRA.precio)}/mes`, grupo: "extra" },
    { id: "cuenta_extra_trimestral", nombre: "Cuenta extra · trimestral", precio: `${eur(precioTrimestral({ precio: CUENTA_EXTRA.precio }))}/3 meses`, grupo: "extra" },
    { id: "cuenta_extra_anual", nombre: "Cuenta extra · anual", precio: `${eur(precioAnual({ precio: CUENTA_EXTRA.precio }))}/año`, grupo: "extra" },
    {
      id: "recarga_respuestas",
      nombre: `${RECARGA_RESPUESTAS.cantidad.toLocaleString("es", { useGrouping: "always" })} respuestas extra`,
      precio: `${PLANES_CATALOGO.filter((p) => RECARGA_RESPUESTAS.precios[p.id] !== undefined)
        .map((p) => `${p.nombre} ${eur(RECARGA_RESPUESTAS.precios[p.id] ?? 0)}`)
        .join(" · ")} (pago único)`,
      grupo: "extra",
    },
    { id: "analisis_extra", nombre: "Análisis de conversaciones extra", precio: `${eur(RECARGA_ANALISIS.precio)} cada uno`, grupo: "extra" },
    { id: "acompanamiento", nombre: "Acompañamiento", precio: `${eur(ACOMPANAMIENTO.mensual)}/mes`, grupo: "servicio" },
  ];
}

/**
 * Producto de una linea de factura: por los metadatos del precio (plan y periodo) o, si no
 * tiene precio propio, por el tipo de cobro.
 */
export function productoDeLinea(metaPrecio: Record<string, string> | null | undefined, tipo: string): string {
  const plan = metaPrecio?.plan;
  if (plan && plan !== "acompanamiento") {
    if (metaPrecio?.tipo === "anual") return `${plan}_anual`;
    if (metaPrecio?.tipo === "trimestral") return `${plan}_trimestral`;
    return plan;
  }
  if (plan === "acompanamiento") return "acompanamiento";
  return tipo;
}

export function nombreProducto(id: string | null | undefined, porDefecto = "Otro"): string {
  if (!id) return porDefecto;
  return catalogoProductos().find((p) => p.id === id)?.nombre ?? (id === "devolucion" ? "Devolución" : porDefecto);
}
