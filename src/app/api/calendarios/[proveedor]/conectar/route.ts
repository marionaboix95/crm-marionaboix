import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { requireAdmin } from "@/lib/api-auth";
import { urlVuelta } from "@/lib/calendarios";
import { crearState, credencialesApp, esProveedor, urlAutorizacion } from "@/lib/calendarios-reglas";
import { firmar } from "@/lib/cifrado";
import { opcionesDeCookie } from "@/lib/supabase/cookies";

export const dynamic = "force-dynamic";

const COOKIE_NONCE = "sv_cal_nonce";

/** Primer paso del clic «Conectar»: manda a la persona a aceptar en Google, GHL o Calendly. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ proveedor: string }> }) {
  const { proveedor } = await params;
  const volver = (q: string) => NextResponse.redirect(new URL(`/calendario?${q}`, request.url));
  if (!esProveedor(proveedor)) return volver("error=calendario");
  const auth = await requireAdmin();
  if ("response" in auth) return volver("error=permiso");
  if (auth.member.soloLectura) return volver("error=permiso");
  const app = credencialesApp(proveedor);
  if (!app) return volver("error=no_configurado");
  const nonce = randomBytes(16).toString("base64url");
  const state = crearState(
    { t: auth.member.tenantId, u: auth.member.id, p: proveedor, n: nonce, e: Date.now() + 10 * 60 * 1000 },
    firmar
  );
  const r = NextResponse.redirect(urlAutorizacion(proveedor, app.id, urlVuelta(proveedor), state));
  r.cookies.set(COOKIE_NONCE, nonce, { ...opcionesDeCookie(), maxAge: 600 });
  return r;
}
