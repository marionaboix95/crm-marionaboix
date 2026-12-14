import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";

/**
 * Panel de administradora: lo que consigue Settervia en cada cuenta (conversaciones,
 * agendas, ventas que sus clientes atribuyen al setter, test A/B). Solo cifras agregadas,
 * para ver qué cuentas van bien, a quién ayudar y qué casos de éxito pedir.
 */

export interface ResultadoCuenta {
  tenantId: string;
  nombre: string;
  plan: string;
  conversaciones: number;
  respondieron: number;
  agendas: number;
  ventas: number;
  importe: number;
  moneda: string;
  sinAsignar: number;
  ventasConectadas: boolean;
  testsActivos: number;
}

type Fila = Record<string, unknown>;
const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
const filas = (r: unknown): Fila[] => (Array.isArray(r) ? (r as Fila[]) : ((r as { rows?: Fila[] })?.rows ?? []));

export async function resultadosPorCuenta(dias: number): Promise<{ dias: number; cuentas: ResultadoCuenta[] }> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString();
  const r = await db.execute(sql`
    select t.id, t.name, t.plan, (t.ventas_webhook_secreto is not null) as ventas_conectadas,
      (select count(*) from conversations c join contacts ct on ct.id = c.contact_id
        where c.tenant_id = t.id and c.provider <> 'simulador' and ct.source <> 'simulador' and c.created_at >= ${desde}::timestamptz) as conversaciones,
      (select count(distinct m.conversation_id) from messages m join conversations c on c.id = m.conversation_id
        where c.tenant_id = t.id and c.provider <> 'simulador' and m.direction = 'in' and c.created_at >= ${desde}::timestamptz) as respondieron,
      (select count(*) from citas ci where ci.tenant_id = t.id and ci.estado <> 'cancelada' and ci.created_at >= ${desde}::timestamptz) as agendas,
      (select count(*) from ventas v where v.tenant_id = t.id and v.estado = 'pagada' and v.contact_id is not null and v.pagado_at >= ${desde}::timestamptz) as ventas,
      (select coalesce(sum(v.importe), 0) from ventas v where v.tenant_id = t.id and v.estado = 'pagada' and v.contact_id is not null and v.pagado_at >= ${desde}::timestamptz) as importe,
      (select coalesce(max(v.moneda), 'EUR') from ventas v where v.tenant_id = t.id) as moneda,
      (select count(*) from ventas v where v.tenant_id = t.id and v.estado = 'pagada' and v.contact_id is null) as sin_asignar,
      (select count(*) from variantes_ia vi where vi.tenant_id = t.id and vi.activa) as tests
    from tenants t
    order by importe desc, agendas desc, t.name`);
  return {
    dias,
    cuentas: filas(r).map((f) => ({
      tenantId: String(f.id),
      nombre: String(f.name),
      plan: String(f.plan),
      conversaciones: n(f.conversaciones),
      respondieron: n(f.respondieron),
      agendas: n(f.agendas),
      ventas: n(f.ventas),
      importe: n(f.importe),
      moneda: String(f.moneda ?? "EUR"),
      sinAsignar: n(f.sin_asignar),
      ventasConectadas: f.ventas_conectadas === true || f.ventas_conectadas === "t",
      testsActivos: n(f.tests),
    })),
  };
}
