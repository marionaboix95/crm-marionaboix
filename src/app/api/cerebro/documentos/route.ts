import { NextRequest, NextResponse } from "next/server";
import { puedeCrear } from "@/lib/limites";
import { requireAdmin } from "@/lib/api-auth";
import { extraerTexto, guardarDocumento, listarDocumentos, MAX_DOCUMENTOS } from "@/lib/cerebro";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Subir un documento al cerebro (PDF, Word, txt, md, csv). Se extrae el texto en el
 * servidor y se guarda solo el texto; el archivo no se conserva.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const tenantId = auth.member.tenantId;

  const lim = await puedeCrear(tenantId, "documentos");
  if (!lim.ok) return NextResponse.json({ error: lim.error, limite: true }, { status: 403 });
  const existentes = await listarDocumentos(tenantId);
  if (existentes.length >= MAX_DOCUMENTOS) {
    return NextResponse.json(
      { error: `Maximo ${MAX_DOCUMENTOS} documentos. Borra alguno para subir otro.` },
      { status: 400 }
    );
  }

  const form = await request.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: "No llego ningun archivo" }, { status: 400 });
  }
  if (archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "El archivo pasa de 8 MB" }, { status: 400 });
  }

  let texto: string;
  try {
    texto = await extraerTexto(archivo.name, archivo.type, await archivo.arrayBuffer());
  } catch (err) {
    const mensaje = err instanceof Error && err.message.startsWith("Formato") ? err.message : "No se pudo leer el archivo";
    return NextResponse.json({ error: mensaje }, { status: 400 });
  }
  if (texto.length < 20) {
    return NextResponse.json(
      { error: "No hay texto que leer en ese archivo (si es un PDF escaneado, pega el texto en Tu negocio)." },
      { status: 400 }
    );
  }

  const uso = form?.get("uso") === "estilo" ? "estilo" : "negocio";
  const obj = form?.get("objetivo");
  const objetivo = obj === "call_setting" || obj === "closing" ? obj : null;
  const r = await guardarDocumento(tenantId, { nombre: archivo.name, tipo: archivo.type || "texto", texto, uso, objetivo }, auth.member.id);
  return NextResponse.json({ ok: true, ...r }, { status: 201 });
}
