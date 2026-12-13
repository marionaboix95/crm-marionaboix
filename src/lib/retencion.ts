/**
 * Que oferta para quedarse le toca a quien pide la baja (lo usan la pantalla y el servidor).
 * Decision de Mariona (13 dic 2026), como hacen las apps del sector:
 *   - "No lo estoy usando" o "Es algo temporal", con el plan ya pagandose -> modo pausa.
 *   - Cualquier otro motivo (o en la prueba) -> descuento.
 *   - Nada si los pagos no estan activos, ya uso su oferta, ya tiene una en marcha o paga
 *     al año (el anual ya lleva 2 meses gratis).
 */
export type OfertaRetencion = "pausa" | "descuento";

export function ofertaParaBaja(input: {
  motivo: string;
  estado: string;
  periodo: "mensual" | "anual" | null;
  pagosActivos: boolean;
  usada: boolean;
  enMarcha: boolean;
}): OfertaRetencion | null {
  if (!input.pagosActivos || input.usada || input.enMarcha || input.periodo === "anual") return null;
  if ((input.motivo === "no_uso" || input.motivo === "temporal") && input.estado === "activa") return "pausa";
  return "descuento";
}
