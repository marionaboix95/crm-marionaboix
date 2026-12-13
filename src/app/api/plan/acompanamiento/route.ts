import { NextResponse } from "next/server";
import { db } from "@/db";
import { tenants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

/**
 * "Prefiero hablarlo antes": la cuenta pide una llamada para el acompanamiento.
 * Queda marcado en el panel de administradora (no se envia nada a nadie).
 */
export async function POST() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  await db
    .update(tenants)
    .set({ acompanamientoSolicitadoEn: new Date(), updatedAt: new Date() })
    .where(eq(tenants.id, auth.member.tenantId));
  return NextResponse.json({ ok: true });
}
