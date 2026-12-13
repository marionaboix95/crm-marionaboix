import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { crearCuentaAdicional, estadoCuentas } from "@/lib/multicuenta";
import { stripeConfigurado } from "@/lib/stripe";
import { CUENTA_EXTRA, MESES_PAGADOS_ANUAL } from "../../../../config/planes";

export const dynamic = "force-dynamic";

/** Cuentas del plan (principal + adicionales), plazas y precio de una cuenta extra. */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const estado = await estadoCuentas(auth.member.tenantId, auth.member.id);
  const anual = estado.periodo === "anual";
  return NextResponse.json({
    ...estado,
    pagosActivos: stripeConfigurado(),
    puedeGestionar: estado.esPrincipal && auth.member.role === "admin" && !auth.member.soloLectura,
    extra: {
      precio: anual ? CUENTA_EXTRA.precio * MESES_PAGADOS_ANUAL : CUENTA_EXTRA.precio,
      periodo: anual ? "año" : "mes",
      respuestas: CUENTA_EXTRA.respuestas,
      maximo: CUENTA_EXTRA.maximo,
    },
  });
}

/** Añadir una cuenta: { nombre, confirmaPago } (confirmaPago solo si hay que pagar una extra). */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { nombre?: unknown; confirmaPago?: unknown } | null;
  const r = await crearCuentaAdicional({
    tenantId: auth.member.tenantId,
    userId: auth.member.id,
    nombre: typeof body?.nombre === "string" ? body.nombre : "",
    confirmaPago: body?.confirmaPago === true,
  });
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json(r);
}
