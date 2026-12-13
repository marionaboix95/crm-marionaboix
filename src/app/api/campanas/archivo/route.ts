import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { ALLOWED_MIME, safeFilename, signUpload, storageConfigured } from "@/lib/storage";
import { LEAD_MAGNETS } from "../../../../../config/planes";

export const dynamic = "force-dynamic";

/** Paso 1 de la subida del documento: URL firmada para subirlo directo al bucket. */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  if (!storageConfigured()) return NextResponse.json({ error: "La subida de archivos no está activa: pega un enlace" }, { status: 503 });
  const b = (await request.json().catch(() => null)) as { name?: unknown; mime?: unknown; size?: unknown } | null;
  const mime = typeof b?.mime === "string" ? b.mime : "";
  const size = typeof b?.size === "number" ? b.size : 0;
  if (!ALLOWED_MIME[mime]) return NextResponse.json({ error: "Sube un PDF o una imagen (JPG, PNG o WebP)" }, { status: 400 });
  if (size <= 0 || size > LEAD_MAGNETS.maximoMb * 1024 * 1024) {
    return NextResponse.json({ error: `Como máximo ${LEAD_MAGNETS.maximoMb} MB` }, { status: 400 });
  }
  const nombre = safeFilename(typeof b?.name === "string" ? b.name : "documento", mime);
  const key = `lead-magnets/${auth.member.tenantId}/${crypto.randomUUID()}/${nombre}`;
  const uploadUrl = await signUpload(key, mime);
  return NextResponse.json({ key, uploadUrl, nombre });
}
