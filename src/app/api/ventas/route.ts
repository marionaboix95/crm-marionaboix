import { NextRequest, NextResponse } from "next/server";
import { requireMember } from "@/lib/api-auth";
import { canAccessContactId, visibleOwnerId } from "@/lib/team";
import { listarVentas, ventaManual, ventasSinAsignar } from "@/lib/ventas";
import { aCentimos } from "@/lib/ventas-reglas";

export const dynamic = "force-dynamic";

/** Ventas de la cuenta en un rango (?desde=&hasta= ISO) y las que estan sin asignar. */
export async function GET(request: NextRequest) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const p = request.nextUrl.searchParams;
  const hasta = p.get("hasta") ? new Date(p.get("hasta")!) : new Date();
  const desde = p.get("desde") ? new Date(p.get("desde")!) : new Date(hasta.getTime() - 30 * 86_400_000);
  if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime())) return NextResponse.json({ error: "Fechas invalidas" }, { status: 400 });
  const tenantId = auth.member.tenantId;
  return NextResponse.json({
    ventas: await listarVentas(tenantId, desde, hasta, visibleOwnerId(auth.member)),
    sinAsignar: auth.member.role === "admin" ? await ventasSinAsignar(tenantId) : [],
  });
}

/** «Marcar como pagado»: { contactId, importe (euros, texto o numero), moneda?, producto?, fecha? }. */
export async function POST(request: NextRequest) {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const contactId = typeof b?.contactId === "string" ? b.contactId : "";
  const importe = aCentimos(b?.importe);
  if (!contactId) return NextResponse.json({ error: "Falta el contacto" }, { status: 400 });
  if (!importe) return NextResponse.json({ error: "Pon el importe de la venta" }, { status: 400 });
  if (!(await canAccessContactId(auth.member, contactId))) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
  const fecha = typeof b?.fecha === "string" && b.fecha ? new Date(b.fecha) : undefined;
  const id = await ventaManual(
    auth.member.tenantId,
    {
      contactId,
      importe,
      moneda: typeof b?.moneda === "string" ? b.moneda : "EUR",
      producto: typeof b?.producto === "string" ? b.producto : "",
      fecha: fecha && !Number.isNaN(fecha.getTime()) ? fecha : undefined,
    },
    auth.member.id
  );
  if (!id) return NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 });
  return NextResponse.json({ ok: true, id }, { status: 201 });
}
