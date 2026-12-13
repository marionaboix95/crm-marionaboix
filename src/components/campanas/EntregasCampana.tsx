"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CampanaUI } from "@/components/campanas/tipos";

interface Fila {
  id: string;
  autor: string | null;
  nombre: string | null;
  estado: string;
  error: string | null;
  fecha: string;
  entregado: string | null;
  abierto: string | null;
  contactoId: string | null;
  email: string | null;
  telefono: string | null;
}

const fecha = (iso: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function estado(f: Fila): string {
  if (f.estado === "error") return "No se pudo enviar";
  if (f.abierto) return "Lo abrió";
  if (f.entregado) return "Entregado";
  if (f.contactoId) return "Dando sus datos";
  return "Esperando respuesta";
}

/** Quien comento la palabra de una campana y en que punto esta. */
export function EntregasCampana({ campana, onCerrar }: { campana: CampanaUI; onCerrar: () => void }) {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/campanas/${campana.id}/entregas`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { entregas: [] }))
      .then((b) => vivo && setFilas(b.entregas ?? []))
      .catch(() => vivo && setFilas([]));
    return () => {
      vivo = false;
    };
  }, [campana.id]);

  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-lg max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{campana.nombre}</DialogTitle>
          <DialogDescription>Las últimas 50 personas que comentaron {campana.palabras.toUpperCase()}.</DialogDescription>
        </DialogHeader>
        {!filas && <p className="text-sm text-muted-foreground">Cargando...</p>}
        {filas?.length === 0 && <p className="text-sm text-muted-foreground">Todavía no ha comentado nadie.</p>}
        <ul className="divide-y text-sm">
          {filas?.map((f) => (
            <li key={f.id} className="py-2.5 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium truncate">{f.autor ? `@${f.autor}` : f.nombre ?? "Sin nombre"}</span>
                <span className={f.estado === "error" ? "text-xs text-red-600 dark:text-red-400" : "text-xs text-muted-foreground"}>{estado(f)}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {fecha(f.fecha)}
                {f.email ? ` · ${f.email}` : ""}
                {f.telefono ? ` · ${f.telefono}` : ""}
              </p>
              {f.estado === "error" && f.error && <p className="text-xs text-muted-foreground">{f.error}</p>}
              {f.contactoId && (
                <Link href={`/contacts/${f.contactoId}`} className="text-xs text-primary hover:underline">
                  Ver contacto
                </Link>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
