import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { guardarCerebro, historialCerebro, leerCerebro, listarDocumentos, MAX_CARACTERES_CAMPO } from "@/lib/cerebro";
import { getDefaultTemplateFor } from "@/lib/agent/prompt";
import { resolveDefaultTenantId } from "@/lib/tenants";
import { esObjetivo, OBJETIVOS } from "@/lib/estrategia";

export const dynamic = "force-dynamic";

/** Cerebro de la cuenta activa: instrucciones, negocio, documentos e historial. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  const [cerebro, documentos, historial, base, original] = await Promise.all([
    leerCerebro(tenantId),
    listarDocumentos(tenantId),
    historialCerebro(tenantId),
    getDefaultTemplateFor(tenantId),
    resolveDefaultTenantId(),
  ]);
  const esOriginal = tenantId === original;
  return NextResponse.json({
    ...cerebro,
    // Si todavia no escribio las suyas, se le muestran las que usa la IA ahora.
    // En la cuenta original, su cerebro completo. En las demas, solo lo que ellas
    // escriben: la estrategia GoodWood va por debajo segun el objetivo.
    instruccionesActuales: esOriginal ? cerebro.instrucciones || base : cerebro.instrucciones,
    esOriginal,
    objetivos: OBJETIVOS,
    documentos,
    historial: historial.map((h) => ({ id: h.id, fecha: h.createdAt })),
    puedeEditar: auth.member.role === "admin",
    limite: MAX_CARACTERES_CAMPO,
  });
}

/** Guardar (solo admin de la cuenta). Cada guardado queda en el historial. */
export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as {
    instrucciones?: unknown;
    negocio?: unknown;
    objetivo?: unknown;
    restaurar?: unknown;
  } | null;

  if (typeof body?.restaurar === "string") {
    const historial = await historialCerebro(auth.member.tenantId, 100);
    const copia = historial.find((h) => h.id === body.restaurar);
    if (!copia) return NextResponse.json({ error: "Version no encontrada" }, { status: 404 });
    await guardarCerebro(
      auth.member.tenantId,
      { instrucciones: copia.instrucciones, negocio: copia.negocio },
      auth.member.id
    );
    return NextResponse.json({ ok: true });
  }

  const instrucciones = typeof body?.instrucciones === "string" ? body.instrucciones : "";
  const negocio = typeof body?.negocio === "string" ? body.negocio : "";
  if (instrucciones.length > MAX_CARACTERES_CAMPO || negocio.length > MAX_CARACTERES_CAMPO) {
    return NextResponse.json({ error: "El texto es demasiado largo" }, { status: 400 });
  }
  const objetivo = esObjetivo(body?.objetivo) ? body.objetivo : undefined;
  await guardarCerebro(auth.member.tenantId, { instrucciones, negocio, objetivo }, auth.member.id);
  return NextResponse.json({ ok: true });
}
