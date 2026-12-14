import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/api-auth";
import { resultadosPorCuenta } from "@/lib/resultados-admin";

export const dynamic = "force-dynamic";

/** Resultados agregados de cada cuenta (solo cifras: nada de conversaciones ni contactos). */
export async function GET(request: NextRequest) {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const dias = Number(request.nextUrl.searchParams.get("dias"));
  return NextResponse.json(await resultadosPorCuenta([7, 30, 90].includes(dias) ? dias : 30));
}
