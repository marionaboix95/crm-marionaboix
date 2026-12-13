import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/api-auth";
import { informeIngresos } from "@/lib/ingresos";
import { rangoVentas } from "@/lib/ventas-periodo";

export const dynamic = "force-dynamic";

/**
 * Panel de Ventas: ?periodo=mes|30|60|90|180|personalizado (&desde=AAAA-MM-DD&hasta=AAAA-MM-DD).
 * Por defecto, este mes.
 */
export async function GET(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const q = request.nextUrl.searchParams;
  return NextResponse.json(await informeIngresos(rangoVentas(q.get("periodo"), q.get("desde"), q.get("hasta"))));
}
