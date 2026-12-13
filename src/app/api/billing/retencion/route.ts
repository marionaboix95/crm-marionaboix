import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { aceptarDescuento, activarPausa, bajarDePlan, salirDePausa } from "@/lib/facturacion";

export const dynamic = "force-dynamic";

/**
 * Ofertas para quedarse, desde el paso de la baja:
 *   POST { oferta: "bajar" }                -> al plan inferior (si le resulta caro)
 *   POST { oferta: "descuento" }            -> 30 % durante 3 meses (una vez)
 *   POST { oferta: "pausa", meses: 1..3 }   -> modo pausa a 1,99 €/mes, vuelve sola
 *   DELETE                                  -> salir de la pausa ya (o anularla)
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (auth.member.soloLectura) {
    return NextResponse.json({ error: "En modo solo lectura no se puede cambiar" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as { oferta?: unknown; meses?: unknown } | null;
  try {
    if (body?.oferta === "bajar") {
      const r = await bajarDePlan(auth.member.tenantId);
      return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
    }
    if (body?.oferta === "descuento") {
      const r = await aceptarDescuento(auth.member.tenantId);
      return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
    }
    if (body?.oferta === "pausa") {
      const meses = typeof body.meses === "number" ? body.meses : 3;
      const r = await activarPausa(auth.member.tenantId, meses);
      return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
    }
    return NextResponse.json({ error: "Oferta no valida" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "No se pudo aplicar ahora. Prueba en unos minutos." }, { status: 502 });
  }
}

export async function DELETE() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (auth.member.soloLectura) {
    return NextResponse.json({ error: "En modo solo lectura no se puede cambiar" }, { status: 403 });
  }
  try {
    const r = await salirDePausa(auth.member.tenantId);
    return "error" in r ? NextResponse.json(r, { status: 400 }) : NextResponse.json(r);
  } catch {
    return NextResponse.json({ error: "No se pudo cambiar ahora. Prueba en unos minutos." }, { status: 502 });
  }
}
