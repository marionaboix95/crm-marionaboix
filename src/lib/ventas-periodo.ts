/**
 * Periodos del panel de Ventas (como Hotmart): este mes, ultimos 30/60/90 dias, 6 meses o
 * personalizado. Funciones puras (con tests). Los dias se cuentan en UTC; `hasta` es exclusivo.
 */
export type PeriodoVentas = "mes" | "30" | "60" | "90" | "180" | "personalizado";

export const PERIODOS_VENTAS: Array<{ id: PeriodoVentas; nombre: string }> = [
  { id: "mes", nombre: "Este mes" },
  { id: "30", nombre: "Últimos 30 días" },
  { id: "60", nombre: "Últimos 60 días" },
  { id: "90", nombre: "Últimos 90 días" },
  { id: "180", nombre: "Últimos 6 meses" },
  { id: "personalizado", nombre: "Personalizado" },
];

export interface RangoVentas {
  periodo: PeriodoVentas;
  /** Primer dia incluido (AAAA-MM-DD). */
  desde: string;
  /** Ultimo dia incluido (AAAA-MM-DD). */
  hasta: string;
  /** Agrupacion del grafico: por dia hasta 92 dias, por mes si es mas largo. */
  paso: "dia" | "mes";
}

const DIA = 86_400_000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const aFecha = (s: string) => new Date(`${s}T00:00:00Z`);

export function rangoVentas(periodo: string | null, desde?: string | null, hasta?: string | null, ahora = new Date()): RangoVentas {
  const hoy = aFecha(iso(ahora));
  let p: PeriodoVentas = (PERIODOS_VENTAS.some((x) => x.id === periodo) ? periodo : "mes") as PeriodoVentas;
  let ini: Date;
  let fin = hoy;
  if (p === "personalizado") {
    const a = desde && FECHA.test(desde) ? aFecha(desde) : null;
    const b = hasta && FECHA.test(hasta) ? aFecha(hasta) : null;
    if (!a || !b || isNaN(a.getTime()) || isNaN(b.getTime())) {
      p = "mes";
      ini = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
    } else {
      [ini, fin] = a <= b ? [a, b] : [b, a];
      // Como mucho 3 años de golpe.
      if (fin.getTime() - ini.getTime() > 1095 * DIA) ini = new Date(fin.getTime() - 1095 * DIA);
    }
  } else if (p === "mes") {
    ini = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
  } else {
    ini = new Date(hoy.getTime() - (Number(p) - 1) * DIA);
  }
  const dias = Math.round((fin.getTime() - ini.getTime()) / DIA) + 1;
  return { periodo: p, desde: iso(ini), hasta: iso(fin), paso: dias <= 92 ? "dia" : "mes" };
}

/** Limites para la consulta: desde incluido, hasta EXCLUSIVO (el dia siguiente al ultimo). */
export function limitesConsulta(r: RangoVentas): { desde: Date; hasta: Date } {
  return { desde: aFecha(r.desde), hasta: new Date(aFecha(r.hasta).getTime() + DIA) };
}

/** Claves de cada barra del grafico (AAAA-MM-DD por dia o AAAA-MM por mes), en orden. */
export function puntosSerie(r: RangoVentas): string[] {
  const puntos: string[] = [];
  if (r.paso === "dia") {
    for (let t = aFecha(r.desde).getTime(); t <= aFecha(r.hasta).getTime(); t += DIA) puntos.push(iso(new Date(t)));
  } else {
    const a = aFecha(r.desde);
    const b = aFecha(r.hasta);
    for (let d = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1)); d <= b; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      puntos.push(iso(d).slice(0, 7));
    }
  }
  return puntos;
}
