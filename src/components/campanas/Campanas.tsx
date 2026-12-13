"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, FileText, Link2, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/PageHeader";
import { CampanaEditor } from "@/components/campanas/CampanaEditor";
import { EntregasCampana } from "@/components/campanas/EntregasCampana";
import type { CampanaUI, DatosCampanas } from "@/components/campanas/tipos";

/**
 * Campanas de palabra clave con lead magnet: «comenta GUÍA y te la mando». Cada campana
 * tiene su palabra, su documento, los datos que se piden antes y que hace la IA despues.
 */
export function Campanas() {
  const [d, setD] = useState<DatosCampanas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState<CampanaUI | "nueva" | null>(null);
  const [viendo, setViendo] = useState<CampanaUI | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/campanas", { cache: "no-store" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return setError(body.error ?? "No se pudieron cargar las campañas");
    setError(null);
    setD(body);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function cambiarActiva(c: CampanaUI) {
    const r = await fetch(`/api/campanas/${c.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activa: !c.activa }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success(c.activa ? "Campaña pausada" : "Campaña activada");
    void cargar();
  }

  const total = d?.campanas.length ?? 0;
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Palabras clave"
        subtitle="Quien comenta tu palabra en un post o reel recibe por privado lo que prometiste, y tu setter sigue la conversación."
        actions={
          d?.puedeEditar && total < (d?.maximo ?? 0) ? (
            <Button onClick={() => setEditando("nueva")} className="cursor-pointer" aria-label="Nueva campaña">
              <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Nueva campaña</span>
            </Button>
          ) : null
        }
      />

      {error && <p className="rounded-xl border p-4 text-sm text-muted-foreground">{error}</p>}
      {!d && !error && <p className="text-sm text-muted-foreground">Cargando...</p>}

      {d && !d.iaActiva && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
          <span>
            Tu setter de IA está apagado en Instagram y Facebook: el primer mensaje sale igual, pero si te contestan nadie seguirá la
            conversación. Actívalo en{" "}
            <Link href="/cerebro" className="font-medium text-primary underline underline-offset-2">
              Cerebro
            </Link>
            .
          </span>
        </p>
      )}

      {d && total === 0 && (
        <div className="rounded-2xl border bg-card p-6 text-sm shadow-sm space-y-3">
          <p className="font-semibold text-base">Regala una guía y convierte comentarios en conversaciones</p>
          <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
            <li>Elige una palabra (por ejemplo GUÍA) y sube tu documento o pega su enlace.</li>
            <li>Si quieres, pide el email o el teléfono antes de mandarlo: se guardan en la ficha del contacto.</li>
            <li>En tu post o reel di «comenta GUÍA y te la mando».</li>
            <li>Tu setter lo entrega y sigue la conversación para agendar.</li>
          </ol>
          {d.puedeEditar && (
            <Button onClick={() => setEditando("nueva")} className="cursor-pointer">
              <Plus className="h-4 w-4" /> Crear mi primera campaña
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-3">
        {d?.campanas.map((c) => (
          <article key={c.id} className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold">{c.nombre}</h2>
                <p className="text-sm text-muted-foreground">
                  Palabra: <span className="font-medium text-foreground">{c.palabras.toUpperCase()}</span>
                </p>
              </div>
              <Badge variant={c.activa ? "default" : "outline"}>{c.activa ? "Activa" : "Pausada"}</Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                {c.recursoTipo === "archivo" ? <FileText className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
                {c.recursoTipo === "archivo" ? c.archivoNombre ?? "Documento" : "Enlace"}
              </span>
              <span>{c.pedirDatos.length || c.preguntaExtra ? "Pide datos antes" : "Entrega directa"}</span>
              <span>{c.despues === "setting" ? "Después: sigue para agendar" : "Después: solo entrega"}</span>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                ["Comentarios", c.metricas.comentarios],
                ["Entregados", c.metricas.entregados],
                ["Abiertos", c.metricas.abiertos],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-muted/50 p-2">
                  <dd className="text-lg font-semibold tabular-nums">{v}</dd>
                  <dt className="text-xs text-muted-foreground">{k} · 30 días</dt>
                </div>
              ))}
            </dl>
            {c.metricas.errores > 0 && (
              <p className="text-xs text-red-600 dark:text-red-400">{c.metricas.errores} mensajes no se pudieron enviar. Mira el detalle en «Personas».</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setViendo(c)} className="cursor-pointer">
                <Users className="h-4 w-4" /> Personas
              </Button>
              {d.puedeEditar && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setEditando(c)} className="cursor-pointer">
                    Editar
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => cambiarActiva(c)} className="cursor-pointer">
                    {c.activa ? "Pausar" : "Activar"}
                  </Button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      {d && editando && (
        <CampanaEditor
          campana={editando === "nueva" ? null : editando}
          datos={d}
          onCerrar={() => setEditando(null)}
          onGuardada={() => {
            setEditando(null);
            void cargar();
          }}
        />
      )}
      {viendo && <EntregasCampana campana={viendo} onCerrar={() => setViendo(null)} />}
    </div>
  );
}
