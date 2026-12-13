import { NextResponse } from "next/server";
import { abrirEntrega } from "@/lib/lead-magnet";

export const dynamic = "force-dynamic";

/**
 * Enlace de un lead magnet (/d/<codigo>): cuenta la apertura y lleva al documento.
 * Publico: lo abre quien comento la palabra, sin cuenta.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  try {
    const r = await abrirEntrega(codigo);
    if (r) return NextResponse.redirect(r.url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.warn("[lead-magnet] apertura", err instanceof Error ? err.message : err);
  }
  return new NextResponse(
    "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Enlace no disponible</title>" +
      "<body style='font-family:system-ui;padding:2rem;max-width:32rem;margin:auto;color:#141C33'><h1 style='font-size:1.25rem'>Este enlace no está disponible</h1>" +
      "<p>Puede que haya caducado. Vuelve al chat de Instagram y pide que te lo manden otra vez.</p></body>",
    { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}
