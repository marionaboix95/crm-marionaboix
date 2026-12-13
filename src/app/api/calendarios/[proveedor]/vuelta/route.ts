import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { completarConexion } from "@/lib/calendarios";
import { esProveedor, leerState } from "@/lib/calendarios-reglas";
import { firmaValida } from "@/lib/cifrado";

export const dynamic = "force-dynamic";

const COOKIE_NONCE = "sv_cal_nonce";

/** Vuelta del OAuth: comprueba el state, guarda la conexion y prepara los avisos de citas. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ proveedor: string }> }) {
  const { proveedor: enUrl } = await params;
  // «subcuenta» es el alias de GoHighLevel (no admite «ghl» en la direccion de vuelta).
  const proveedor = enUrl === "subcuenta" ? "ghl" : enUrl;
  const volver = (q: string) => {
    const r = NextResponse.redirect(new URL(`/calendario?${q}`, request.url));
    r.cookies.delete(COOKIE_NONCE);
    return r;
  };
  if (!esProveedor(proveedor)) return volver("error=calendario");
  const q = request.nextUrl.searchParams;
  if (q.get("error")) return volver("error=cancelado");
  const state = leerState(q.get("state"), firmaValida);
  const nonce = request.cookies.get(COOKIE_NONCE)?.value;
  const auth = await requireAdmin();
  if ("response" in auth) return volver("error=permiso");
  if (
    !state ||
    state.p !== proveedor ||
    !nonce ||
    state.n !== nonce ||
    state.t !== auth.member.tenantId ||
    state.u !== auth.member.id ||
    auth.member.soloLectura
  ) {
    return volver("error=caducado");
  }
  const codigo = q.get("code");
  if (!codigo) return volver("error=cancelado");
  try {
    await completarConexion(auth.member.tenantId, auth.member.id, proveedor, codigo);
    return volver(`conectado=${proveedor}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "No se pudo conectar";
    console.error("[calendarios] conectar", proveedor, msg);
    return volver(`error=fallo&detalle=${encodeURIComponent(msg.slice(0, 160))}`);
  }
}
