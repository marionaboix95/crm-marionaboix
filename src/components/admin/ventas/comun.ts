/** Tipos y formatos compartidos por las pestañas del panel de Ventas. */
import type { ClienteFila } from "../ClientesIngresos";

export interface InformeVentas {
  rango: { periodo: string; desde: string; hasta: string; paso: "dia" | "mes" };
  resumen: {
    vendido: number;
    ventas: number;
    ticketMedio: number;
    recompras: number;
    vecesRecompra: number;
    mrr: number;
    clientesPago: number;
    enPrueba: number;
    cuentasExtra: number;
    porTipo: Array<{ tipo: string; nombre: string; importe: number; unidades: number }>;
  };
  serie: Array<{ punto: string; total: number }>;
  productos: Array<{ id: string; nombre: string; precio: string; grupo: string; vendido: number; unidades: number; activos: number | null }>;
  clientes: ClienteFila[];
  ultimosCobros: Array<{
    id: string;
    fecha: string;
    cuenta: string;
    email: string | null;
    tipo: string;
    nombreTipo: string;
    producto: string;
    concepto: string;
    importe: number;
    ref: string;
  }>;
}

export const eur = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: "always" }).format(n);

export const COLOR: Record<string, string> = {
  plan: "bg-primary",
  cuenta_extra: "bg-sky-500",
  recarga_respuestas: "bg-amber-500",
  analisis_extra: "bg-violet-500",
  acompanamiento: "bg-emerald-500",
  montaje: "bg-slate-400",
  devolucion: "bg-red-500",
  otro: "bg-slate-300",
};

export const PERIODOS = [
  { id: "mes", nombre: "Este mes", frase: "Este mes has vendido" },
  { id: "30", nombre: "30 días", frase: "En los últimos 30 días has vendido" },
  { id: "60", nombre: "60 días", frase: "En los últimos 60 días has vendido" },
  { id: "90", nombre: "90 días", frase: "En los últimos 90 días has vendido" },
  { id: "180", nombre: "6 meses", frase: "En los últimos 6 meses has vendido" },
  { id: "personalizado", nombre: "Personalizado", frase: "En estas fechas has vendido" },
];

export function fechaCorta(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("es", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function fechaHora(iso: string) {
  return new Date(iso).toLocaleString("es", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
