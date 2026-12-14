import { NextRequest, NextResponse } from "next/server";
import { cuentaDeSecretoVentas, registrarVenta } from "@/lib/ventas";
import { esFuenteVenta, leerVenta } from "@/lib/ventas-reglas";

export const dynamic = "force-dynamic";

/**
 * Avisos de ventas de una cuenta: /api/webhooks/ventas/<secreto>?fuente=hotmart|stripe|ghl|webhook
 * La URL lleva el secreto de la cuenta (como el webhook de citas de GoHighLevel). Los avisos
 * que no son una venta (otros eventos de Stripe, carritos abandonados...) se responden 200 y
 * se ignoran, para que la herramienta no los reintente.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ secreto: string }> }) {
  const { secreto } = await params;
  const tenantId = await cuentaDeSecretoVentas(secreto);
  if (!tenantId) return NextResponse.json({ ok: false }, { status: 404 });
  const fuenteTxt = request.nextUrl.searchParams.get("fuente") ?? "webhook";
  const fuente = esFuenteVenta(fuenteTxt) ? fuenteTxt : "webhook";

  const texto = await request.text();
  let cuerpo: unknown = null;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    // Algunas herramientas mandan formulario (x-www-form-urlencoded).
    cuerpo = Object.fromEntries(new URLSearchParams(texto));
  }
  const venta = leerVenta(fuente, cuerpo);
  if (!venta) return NextResponse.json({ ok: true, ignorado: true });
  try {
    const r = await registrarVenta(tenantId, fuente, venta);
    return NextResponse.json({ ok: true, asignada: r.asignada });
  } catch (err) {
    console.error("[ventas] aviso", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
