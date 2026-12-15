import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { guardarCerebro, historialCerebro, leerCerebro, listarDocumentos, MAX_CARACTERES_CAMPO } from "@/lib/cerebro";
import { getDefaultTemplateFor } from "@/lib/agent/prompt";
import { resolveDefaultTenantId } from "@/lib/tenants";
import { CALL_SETTING, CLOSING, esObjetivo, OBJETIVOS } from "@/lib/estrategia";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { limitesDePlan } from "@/lib/limites";
import { asegurarEtapaVenta } from "@/lib/objetivos";

export const dynamic = "force-dynamic";

/** Cerebro de la cuenta activa: instrucciones, negocio, documentos e historial. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;
  if (auth.member.role === "admin") {
    const { migrarCorreccionesAntiguas } = await import("@/lib/simulador-aprender");
    await migrarCorreccionesAntiguas(tenantId).catch((err) => console.error("[cerebro] migrar correcciones", err));
  }
  const [cerebro, documentos, historial, base, original, [cuenta]] = await Promise.all([
    leerCerebro(tenantId),
    listarDocumentos(tenantId),
    historialCerebro(tenantId),
    getDefaultTemplateFor(tenantId),
    resolveDefaultTenantId(),
    db.select({ plan: tenants.plan }).from(tenants).where(eq(tenants.id, tenantId)).limit(1),
  ]);
  const esOriginal = tenantId === original;
  return NextResponse.json({
    ...cerebro,
    // Si todavia no escribio las suyas, se le muestran las que usa la IA ahora.
    // En la cuenta original, su cerebro completo. En las demas, solo lo que ellas
    // escriben: la estrategia GoodWood va por debajo segun el objetivo.
    instruccionesActuales: esOriginal ? cerebro.instrucciones || base : cerebro.instrucciones,
    esOriginal,
    bases: { call_setting: CALL_SETTING, closing: CLOSING },
    objetivos: OBJETIVOS,
    objetivosPermitidos: limitesDePlan(cuenta?.plan).objetivos,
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
    enlaceSetting?: unknown;
    enlaceClosing?: unknown;
    reglasObjetivo?: unknown;
    restaurar?: unknown;
    instruccionesSetting?: unknown;
    instruccionesClosing?: unknown;
    borrarCorreccion?: unknown;
  } | null;

  if (typeof body?.borrarCorreccion === "string") {
    const { db: base } = await import("@/db");
    const { cerebros } = await import("@/db/schema");
    const actual = await leerCerebro(auth.member.tenantId);
    await base
      .update(cerebros)
      .set({ correcciones: actual.correcciones.filter((c) => c.id !== body.borrarCorreccion) })
      .where(eq(cerebros.tenantId, auth.member.tenantId));
    return NextResponse.json({ ok: true });
  }

  if (typeof body?.restaurar === "string") {
    const historial = await historialCerebro(auth.member.tenantId, 100);
    const copia = historial.find((h) => h.id === body.restaurar);
    if (!copia) return NextResponse.json({ error: "Version no encontrada" }, { status: 404 });
    await guardarCerebro(
      auth.member.tenantId,
      {
        instrucciones: copia.instrucciones,
        negocio: copia.negocio,
        ...(copia.instruccionesSetting !== null ? { instruccionesSetting: copia.instruccionesSetting } : {}),
        ...(copia.instruccionesClosing !== null ? { instruccionesClosing: copia.instruccionesClosing } : {}),
      },
      auth.member.id
    );
    return NextResponse.json({ ok: true });
  }

  const instrucciones = typeof body?.instrucciones === "string" ? body.instrucciones : "";
  const negocio = typeof body?.negocio === "string" ? body.negocio : "";
  const instruccionesSetting = typeof body?.instruccionesSetting === "string" ? body.instruccionesSetting : undefined;
  const instruccionesClosing = typeof body?.instruccionesClosing === "string" ? body.instruccionesClosing : undefined;
  if (
    instrucciones.length > MAX_CARACTERES_CAMPO ||
    negocio.length > MAX_CARACTERES_CAMPO ||
    (instruccionesSetting?.length ?? 0) > MAX_CARACTERES_CAMPO ||
    (instruccionesClosing?.length ?? 0) > MAX_CARACTERES_CAMPO
  ) {
    return NextResponse.json({ error: "El texto es demasiado largo" }, { status: 400 });
  }
  const objetivo = esObjetivo(body?.objetivo) ? body.objetivo : undefined;
  if (objetivo === "ambos") {
    const [cuenta] = await db.select({ plan: tenants.plan }).from(tenants).where(eq(tenants.id, auth.member.tenantId)).limit(1);
    if (limitesDePlan(cuenta?.plan).objetivos < 2) {
      return NextResponse.json(
        { error: "Usar las dos llamadas a la vez es de los planes Pro y Premium. Mejora tu plan en «Mi plan».", limite: true },
        { status: 403 }
      );
    }
  }
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : undefined);
  const enlace = (v: unknown) => {
    const t = texto(v);
    if (t === undefined || t === "") return t;
    return /^https?:\/\/\S+$/i.test(t) ? t : null;
  };
  const enlaceSetting = enlace(body?.enlaceSetting);
  const enlaceClosing = enlace(body?.enlaceClosing);
  if (enlaceSetting === null || enlaceClosing === null) {
    return NextResponse.json({ error: "El enlace de reserva tiene que empezar por https://" }, { status: 400 });
  }
  await guardarCerebro(
    auth.member.tenantId,
    { instrucciones, negocio, objetivo, enlaceSetting, enlaceClosing, reglasObjetivo: texto(body?.reglasObjetivo), instruccionesSetting, instruccionesClosing },
    auth.member.id
  );
  if (objetivo === "ambos") await asegurarEtapaVenta(auth.member.tenantId);
  return NextResponse.json({ ok: true });
}
