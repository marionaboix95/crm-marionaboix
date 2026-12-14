import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, requireMember } from "@/lib/api-auth";
import { calendariosVistos, guardarTipoCalendario, objetivoDeCuenta, quitarTipoCalendario } from "@/lib/tipo-llamada";

export const dynamic = "force-dynamic";

const TIPOS = ["setting", "closing", "ignorar"] as const;

/** Calendarios de los que han llegado citas y que es cada uno (call setting o closing). */
export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const [calendarios, objetivo] = await Promise.all([calendariosVistos(auth.member.tenantId), objetivoDeCuenta(auth.member.tenantId)]);
  return NextResponse.json({ calendarios, objetivo });
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as { clave?: unknown; nombre?: unknown; llamada?: unknown } | null;
  const clave = typeof body?.clave === "string" ? body.clave.trim().slice(0, 160) : "";
  if (!clave) return NextResponse.json({ error: "Falta el calendario" }, { status: 400 });
  const nombre = typeof body?.nombre === "string" ? body.nombre.slice(0, 160) : "";
  if (body?.llamada === null || body?.llamada === "") {
    await quitarTipoCalendario(auth.member.tenantId, clave);
    return NextResponse.json({ ok: true });
  }
  const llamada = TIPOS.find((t) => t === body?.llamada);
  if (!llamada) return NextResponse.json({ error: "Tipo no válido" }, { status: 400 });
  await guardarTipoCalendario(auth.member.tenantId, clave, nombre, llamada);
  return NextResponse.json({ ok: true });
}
