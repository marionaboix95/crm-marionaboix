import "server-only";
import { db } from "@/db";
import { and, eq, sql } from "drizzle-orm";
import { calendariosTipo, cerebros } from "@/db/schema";
import { tipoDeCalendario, type LlamadaCalendario, type ObjetivoCuenta } from "@/lib/tipo-llamada-reglas";

/**
 * Que es cada calendario de la cuenta (call setting o closing). Cada cuenta lo marca una
 * vez en Calendario > «¿Qué es cada calendario?». Con un solo objetivo no hace falta:
 * todas las citas son de ese tipo. Reglas puras en tipo-llamada-reglas.ts.
 */

export async function objetivoDeCuenta(tenantId: string): Promise<ObjetivoCuenta> {
  const [c] = await db.select({ objetivo: cerebros.objetivo }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  const o = c?.objetivo;
  return o === "closing" || o === "ambos" ? o : "call_setting";
}

export async function mapaCalendarios(tenantId: string): Promise<Map<string, LlamadaCalendario>> {
  const filas = await db.select({ clave: calendariosTipo.clave, llamada: calendariosTipo.llamada }).from(calendariosTipo).where(eq(calendariosTipo.tenantId, tenantId));
  return new Map(filas.map((f) => [f.clave, f.llamada as LlamadaCalendario]));
}

export interface CalendarioVisto {
  clave: string;
  nombre: string;
  citas: number;
  ultima: string | null;
  /** Lo que marco la cuenta, o null si aun no lo ha marcado. */
  llamada: LlamadaCalendario | null;
  /** Lo que se usa de verdad (lo marcado, o el objetivo unico de la cuenta). */
  efectiva: LlamadaCalendario | null;
}

/** Calendarios de los que han llegado citas, con lo que es cada uno. */
export async function calendariosVistos(tenantId: string): Promise<CalendarioVisto[]> {
  const [mapa, objetivo, filas] = await Promise.all([
    mapaCalendarios(tenantId),
    objetivoDeCuenta(tenantId),
    db.execute(sql`
      select coalesce(nullif(calendario_id, ''), calendario) as clave,
        max(calendario) as nombre, count(*) as citas, max(inicio) as ultima
      from citas
      where tenant_id = ${tenantId}::uuid and origen <> 'manual' and coalesce(nullif(calendario_id, ''), calendario) is not null
      group by 1 order by count(*) desc limit 40`),
  ]);
  const lista = (Array.isArray(filas) ? filas : ((filas as { rows?: unknown[] }).rows ?? [])) as Array<Record<string, unknown>>;
  return lista.map((f) => {
    const clave = String(f.clave);
    const llamada = mapa.get(clave) ?? null;
    return {
      clave,
      nombre: String(f.nombre ?? clave),
      citas: Number(f.citas ?? 0),
      ultima: f.ultima ? new Date(String(f.ultima)).toISOString() : null,
      llamada,
      efectiva: tipoDeCalendario({ calendarioId: clave, calendario: String(f.nombre ?? "") }, mapa, objetivo),
    };
  });
}

export async function guardarTipoCalendario(tenantId: string, clave: string, nombre: string, llamada: LlamadaCalendario): Promise<void> {
  await db
    .insert(calendariosTipo)
    .values({ tenantId, clave, nombre, llamada })
    .onConflictDoUpdate({ target: [calendariosTipo.tenantId, calendariosTipo.clave], set: { nombre, llamada, updatedAt: new Date() } });
}

export async function quitarTipoCalendario(tenantId: string, clave: string): Promise<void> {
  await db.delete(calendariosTipo).where(and(eq(calendariosTipo.tenantId, tenantId), eq(calendariosTipo.clave, clave)));
}
