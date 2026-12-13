import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { modoLocal } from "@/lib/modo-local";
import { opcionesDeCookie } from "@/lib/supabase/cookies";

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

  // Verificacion en dos pasos: quien la tiene activada pone el codigo antes de entrar.
  if (user && !isPublicPath && !isPublicApi) {
    const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    // La ruta que recibe el codigo tiene que poder llamarse ANTES de tener el codigo
    // (si no, nadie con la verificacion activada podria entrar). Ella misma comprueba
    // que sin el codigo solo se puede verificar o salir.
    const rutaDelCodigo = pathname === "/api/seguridad/dos-pasos";
    if (nivel && nivel.nextLevel === "aal2" && nivel.currentLevel !== "aal2" && !rutaDelCodigo) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Falta el codigo de verificacion" }, { status: 401 });
      }
      const url = request.nextUrl.clone();
      url.pathname = "/auth/verificar";
      url.search = "";
      url.searchParams.set("redirect", pathname);
      return NextResponse.redirect(url);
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
