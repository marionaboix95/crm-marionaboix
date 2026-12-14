import { NextResponse } from "next/server";
import { db } from "@/db";
import { cerebros, enviosChrome } from "@/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireCuentaOriginal } from "@/lib/api-auth";
import { ajustesChrome, horaEspana, limiteAperturas, prepararLista } from "@/lib/instagram-chrome";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Instagram desde Chrome: lista de hoy, nuevos seguidores y registro. Solo la cuenta original. */
export async function GET() {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  await prepararLista(tenantId);
  const ajustes = await ajustesChrome(tenantId);
  const pendientes = await db
    .select()
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), inArray(enviosChrome.estado, ["propuesto", "aprobado", "error"])))
    .orderBy(desc(enviosChrome.createdAt))
    .limit(300);
  const registro = await db
    .select()
    .from(enviosChrome)
    .where(and(eq(enviosChrome.tenantId, tenantId), inArray(enviosChrome.estado, ["enviado", "saltado", "cancelado"])))
    .orderBy(desc(enviosChrome.updatedAt))
    .limit(150);
  const [cer] = await db.select({ noSetear: cerebros.noSetear }).from(cerebros).where(eq(cerebros.tenantId, tenantId)).limit(1);
  return NextResponse.json({
    noSetear: cer?.noSetear ?? [],
    ajustes: { aprobar: ajustes.aprobar, pausadoHasta: ajustes.pausadoHasta, motivoPausa: ajustes.motivoPausa, ultimaEjecucion: ajustes.ultimaEjecucion },
    limiteAperturas: limiteAperturas(ajustes.inicio),
    horaEspana: horaEspana(),
    pendientes,
    registro,
  });
}

/** Aprobar todo lo propuesto de una vez. */
export async function POST(request: Request) {
  const auth = await requireCuentaOriginal();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => ({}))) as { accion?: string; tipo?: string };
  if (body.accion !== "aprobar_todo") return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  const filtros = [eq(enviosChrome.tenantId, auth.member.tenantId), eq(enviosChrome.estado, "propuesto")];
  if (body.tipo === "apertura") filtros.push(eq(enviosChrome.tipo, "apertura"));
  if (body.tipo === "seguimientos") filtros.push(inArray(enviosChrome.tipo, ["seguimiento", "reactivacion"]));
  const r = await db
    .update(enviosChrome)
    .set({ estado: "aprobado", aprobadoAt: new Date(), updatedAt: new Date() })
    .where(and(...filtros))
    .returning({ id: enviosChrome.id });
  return NextResponse.json({ ok: true, aprobados: r.length });
}
