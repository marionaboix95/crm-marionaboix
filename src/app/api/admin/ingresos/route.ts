import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/api-auth";
import { informeIngresos, mesDe } from "@/lib/ingresos";

export const dynamic = "force-dynamic";

/** Ingresos por fuente, recompras y uso de cada cliente (?mes=AAAA-MM, por defecto el actual). */
export async function GET(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const pedido = request.nextUrl.searchParams.get("mes") ?? "";
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : mesDe();
  return NextResponse.json(await informeIngresos(mes));
}
