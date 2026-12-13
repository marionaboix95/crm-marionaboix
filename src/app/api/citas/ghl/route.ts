import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { citas, tenants } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { requireAdmin } from "@/lib/api-auth";
import { secretoGhl } from "@/lib/citas";

export const dynamic = "force-dynamic";

function urlBase(request: NextRequest) {
  return (process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).replace(/\/$/, "");
}

/** Estado de la conexión con GoHighLevel de la cuenta activa (sin enseñar la URL). */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const [t] = await db.select({ s: tenants.ghlWebhookSecreto }).from(tenants).where(eq(tenants.id, auth.member.tenantId)).limit(1);
  const [ultima] = await db
    .select({ creada: citas.createdAt })
    .from(citas)
    .where(and(eq(citas.tenantId, auth.member.tenantId), eq(citas.origen, "ghl")))
    .orderBy(desc(citas.createdAt))
    .limit(1);
  return NextResponse.json({ conectado: Boolean(t?.s), ultimaCita: ultima?.creada ?? null });
}

/** Devuelve la URL del webhook para pegarla en el workflow de GoHighLevel. { rotar: true } la cambia. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as { rotar?: unknown } | null;
  const secreto = await secretoGhl(auth.member.tenantId, b?.rotar === true);
  return NextResponse.json({ url: `${urlBase(request)}/api/webhooks/ghl/${secreto}` });
}
