import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { modoLocal } from "@/lib/modo-local";
import { opcionesDeCookie } from "@/lib/supabase/cookies";
import { COOKIE_DISPOSITIVO, leerCookieDispositivo } from "@/lib/dispositivo";

// `/correo` sirve las plantillas de los correos de acceso: las descarga el servidor de
// autenticacion, que no tiene sesion en el CRM. Son plantillas vacias, sin datos.
// /d: enlaces de lead magnet que abre quien comento la palabra (sin cuenta).
const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/sin-acceso", "/correo", "/bienvenida", "/d"];
// `/api/automations/process` es el sweeper (lo llama el cron con secreto); el resto
// de /api/automations exige sesion.
// Rutas con autenticacion propia (secreto del worker o admin con sesion, resuelto en
// la ruta): el middleware no las manda a /login.
const PUBLIC_API_PREFIXES = [
  "/api/health",
  "/api/webhooks",
  "/api/agent",
  "/api/automations/process",
  "/api/seguimientos/process",
  "/api/simulador",
  "/api/seed",
  // Web de venta: pagar, crear la cuenta tras el pago y formulario de contacto.
  "/api/publico",
];

export async function updateSession(request: NextRequest) {
  // Metodo real de la peticion para la regla de solo lectura (src/lib/api-auth.ts).
  // Se sobrescribe siempre: lo que mande el navegador en esta cabecera no cuenta.
  const cabeceras = new Headers(request.headers);
  cabeceras.set("x-gw-metodo", request.method);
  const siguiente = () => NextResponse.next({ request: { headers: cabeceras } });
  // Modo local: no hay servidor de autenticacion al que preguntarle. Sin esta salida,
  // `createServerClient` recibe undefined y TODA peticion muere antes de renderizar;
  // eso es lo que hacia que el CRM no abriera sin un proyecto de Supabase.
  if (modoLocal()) return siguiente();

  let supabaseResponse = siguiente();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: opcionesDeCookie(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = siguiente();
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublicPath = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  const isPublicApi = PUBLIC_API_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );

  if (!user && !isPublicPath && !isPublicApi) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirect", pathname);
    return NextResponse.redirect(url);
  }

  // Verificacion al entrar (como en las demas apps):
  //  - En un dispositivo de confianza (cookie firmada, 30 dias) no se pide nada.
  //  - Con app de verificacion: el codigo de la app.
  //  - Sin app y con el correo de la plataforma configurado: un codigo por correo la
  //    primera vez en cada dispositivo nuevo (el primer dispositivo de cada persona entra
  //    sin codigo). Sin correo configurado no se pide nada, como hasta ahora.
  // Las dos rutas que reciben esos codigos tienen que poder llamarse sin el codigo:
  // ellas mismas limitan lo que se puede hacer.
  const rutaDelCodigo = pathname === "/api/seguridad/dos-pasos" || pathname === "/api/seguridad/dispositivo";
  if (user && !isPublicPath && !isPublicApi && !rutaDelCodigo) {
    const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const tieneApp = nivel?.nextLevel === "aal2";
    const verificada = nivel?.currentLevel === "aal2";
    const correoPlataforma = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.CORREO_REMITENTE?.trim());
    if (!verificada && (tieneApp || correoPlataforma)) {
      const deConfianza = await leerCookieDispositivo(request.cookies.get(COOKIE_DISPOSITIVO)?.value, user.id);
      if (!deConfianza) {
        if (pathname.startsWith("/api/")) {
          return NextResponse.json({ error: "Falta el código de verificación" }, { status: 401 });
        }
        const url = request.nextUrl.clone();
        url.pathname = tieneApp ? "/auth/verificar" : "/auth/nuevo-dispositivo";
        url.search = "";
        url.searchParams.set("redirect", pathname);
        return NextResponse.redirect(url);
      }
    }
  }

  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.searchParams.delete("redirect");
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
