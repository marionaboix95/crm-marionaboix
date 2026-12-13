import "server-only";
import { db } from "@/db";
import { campanasLead, pipelineStages, pipelines } from "@/db/schema";
import { and, asc, eq, ne } from "drizzle-orm";
import { LEAD_MAGNETS } from "../../config/planes";
import { palabrasRepetidas, validarCampana, type CampanaEntrada } from "@/lib/lead-magnet-reglas";

/** Comprobaciones comunes al crear o editar una campana. */
export async function comprobarCampana(
  tenantId: string,
  cuerpo: unknown,
  idEditando: string | null
): Promise<{ ok: true; campana: CampanaEntrada } | { ok: false; error: string }> {
  const v = validarCampana(cuerpo);
  if (!v.ok) return v;
  const otras = await db
    .select({ id: campanasLead.id, palabras: campanasLead.palabras, archivoKey: campanasLead.archivoKey })
    .from(campanasLead)
    .where(and(eq(campanasLead.tenantId, tenantId), eq(campanasLead.activa, true), idEditando ? ne(campanasLead.id, idEditando) : undefined));
  const repetidas = v.campana.activa ? palabrasRepetidas(v.campana.palabras, otras) : [];
  if (repetidas.length) {
    return { ok: false, error: `La palabra «${repetidas[0].toUpperCase()}» ya la usa otra campaña activa. Usa una distinta en cada una.` };
  }
  if (!idEditando) {
    const total = await db.$count(campanasLead, eq(campanasLead.tenantId, tenantId));
    if (total >= LEAD_MAGNETS.maximoPorCuenta) return { ok: false, error: `Como máximo ${LEAD_MAGNETS.maximoPorCuenta} campañas por cuenta` };
  }
  // El archivo tiene que ser de esta cuenta y existir en el bucket.
  if (v.campana.recursoTipo === "archivo" && v.campana.archivoKey) {
    if (!v.campana.archivoKey.startsWith(`lead-magnets/${tenantId}/`)) return { ok: false, error: "Archivo no válido" };
    const { objectSize, storageConfigured } = await import("@/lib/storage");
    if (!storageConfigured()) return { ok: false, error: "La subida de archivos no está activa: pega un enlace" };
    const tam = await objectSize(v.campana.archivoKey);
    if (tam === null) return { ok: false, error: "El archivo no terminó de subirse. Vuelve a subirlo." };
  }
  // La etapa tiene que ser de esta cuenta.
  if (v.campana.etapaId) {
    const [e] = await db.select({ id: pipelineStages.id }).from(pipelineStages).where(and(eq(pipelineStages.id, v.campana.etapaId), eq(pipelineStages.tenantId, tenantId))).limit(1);
    if (!e) v.campana.etapaId = null;
  }
  return v;
}

/** Etapas del pipeline principal, para elegir a cual va quien llega por la campana. */
export async function etapasParaCampanas(tenantId: string) {
  const [p] = await db.select({ id: pipelines.id }).from(pipelines).where(and(eq(pipelines.tenantId, tenantId), eq(pipelines.isDefault, true))).limit(1);
  if (!p) return [];
  return db
    .select({ id: pipelineStages.id, nombre: pipelineStages.name })
    .from(pipelineStages)
    .where(and(eq(pipelineStages.pipelineId, p.id), eq(pipelineStages.isWon, false), eq(pipelineStages.isLost, false)))
    .orderBy(asc(pipelineStages.order));
}
