import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { secretoVentas } from "@/lib/ventas";
import { urlBaseApp } from "@/lib/calendarios";

export const dynamic = "force-dynamic";

/** Genera (o cambia, con { rotar: true }) la URL de avisos de ventas de la cuenta. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const secreto = await secretoVentas(auth.member.tenantId, b?.rotar === true);
  const base = `${urlBaseApp() || request.nextUrl.origin}/api/webhooks/ventas/${secreto}`;
  return NextResponse.json({
    urls: {
      hotmart: `${base}?fuente=hotmart`,
      stripe: `${base}?fuente=stripe`,
      ghl: `${base}?fuente=ghl`,
      webhook: `${base}?fuente=webhook`,
    },
  });
}
