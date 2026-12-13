import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { campanasLead } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { comprobarCampana, etapasParaCampanas } from "@/lib/lead-magnet-api";
import { metricasCampanas, urlPublica } from "@/lib/lead-magnet";
import { storageConfigured } from "@/lib/storage";
import { getAgentConfig } from "@/lib/agent/config";
import { LEAD_MAGNETS } from "../../../../config/planes";

export const dynamic = "force-dynamic";

/** Campanas de palabra clave con lead magnet de la cuenta, con sus numeros de 30 dias. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const t = auth.member.tenantId;
  try {
    const [campanas, metricas, etapas, ig, fb] = await Promise.all([
      db.select().from(campanasLead).where(eq(campanasLead.tenantId, t)).orderBy(desc(campanasLead.createdAt)),
      metricasCampanas(t),
      etapasParaCampanas(t),
      getAgentConfig(t, "instagram").catch(() => null),
      getAgentConfig(t, "facebook").catch(() => null),
    ]);
    return NextResponse.json({
      campanas: campanas.map((c) => ({
        ...c,
        metricas: metricas.get(c.id) ?? { comentarios: 0, entregados: 0, abiertos: 0, errores: 0 },
      })),
      etapas,
      subidaActiva: storageConfigured(),
      enlaceContado: Boolean(urlPublica()),
      iaActiva: Boolean(ig?.enabled || fb?.enabled),
      maximo: LEAD_MAGNETS.maximoPorCuenta,
      maximoMb: LEAD_MAGNETS.maximoMb,
      puedeEditar: auth.member.role === "admin" && !auth.member.soloLectura,
    });
  } catch (err) {
    console.error("[campanas] GET", err);
    return NextResponse.json({ error: "Las campañas aún no están disponibles en esta cuenta" }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const cuerpo = await request.json().catch(() => null);
  const r = await comprobarCampana(auth.member.tenantId, cuerpo, null);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  const [nueva] = await db.insert(campanasLead).values({ tenantId: auth.member.tenantId, ...r.campana }).returning({ id: campanasLead.id });
  return NextResponse.json({ id: nueva.id }, { status: 201 });
}
