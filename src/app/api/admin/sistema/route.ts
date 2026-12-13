import { NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/api-auth";
import { correoActivo } from "@/lib/correo";
import { credencialesApp, NOMBRE_PROVEEDOR, PROVEEDORES } from "@/lib/calendarios-reglas";

export const dynamic = "force-dynamic";

/**
 * Estado del sistema para la administradora: que servicios de la plataforma estan
 * conectados y que falta. Solo nombres de variables, nunca sus valores.
 */
export async function GET() {
  const auth = await requireSuperadmin();
  if ("response" in auth) return auth.response;
  const e = process.env;
  const hay = (...vars: string[]) => vars.every((v) => Boolean(e[v]?.trim()));
  const falta = (...vars: string[]) => vars.filter((v) => !e[v]?.trim());
  const servicio = (nombre: string, para: string, vars: string[], opcional = false) => ({
    nombre,
    para,
    ok: hay(...vars),
    faltan: falta(...vars),
    opcional,
  });
  return NextResponse.json({
    servicios: [
      servicio("Base de datos (Supabase)", "Todo el CRM", ["DATABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"]),
      servicio("IA (OpenRouter)", "Que el setter conteste", ["OPENROUTER_API_KEY"]),
      servicio("Instagram y Facebook (Zernio)", "Recibir y enviar mensajes", ["ZERNIO_API_KEY", "ZERNIO_WEBHOOK_SECRET"]),
      servicio("Avisos al móvil", "Nueva agenda, cobros, límites", ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"]),
      servicio("Barridos internos", "Seguimientos, avisos y tareas", ["AGENT_WORKER_SECRET"]),
      servicio("Cobros (Stripe)", "Planes, recargas y cuentas extra", ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]),
      { ...servicio("Correo (Resend)", "Avisos por correo y código en dispositivo nuevo", ["RESEND_API_KEY", "CORREO_REMITENTE"]), ok: correoActivo() },
      ...PROVEEDORES.map((p) => {
        const prefijo = p === "google" ? "GOOGLE" : p === "ghl" ? "GHL" : "CALENDLY";
        return {
          ...servicio(`Calendario: ${NOMBRE_PROVEEDOR[p]}`, "Conectar el calendario con un clic", [`${prefijo}_CLIENT_ID`, `${prefijo}_CLIENT_SECRET`], true),
          ok: Boolean(credencialesApp(p)),
        };
      }),
    ],
    app: e.APP_BASE_URL ?? null,
  });
}
