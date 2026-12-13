"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, CircleDashed, TriangleAlert } from "lucide-react";

interface Servicio {
  nombre: string;
  para: string;
  ok: boolean;
  faltan: string[];
  opcional: boolean;
}

/** Que servicios de la plataforma estan conectados y que variables faltan (sin valores). */
export function EstadoSistema() {
  const [datos, setDatos] = useState<{ servicios: Servicio[]; app: string | null } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/admin/sistema", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => vivo && setDatos(d))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);
  if (!datos) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Servicios de Settervia. Las variables se ponen en Vercel → Settings → Environment Variables y después hay que
        volver a publicar.
      </p>
      <ul className="divide-y rounded-xl border bg-card">
        {datos.servicios.map((s) => (
          <li key={s.nombre} className="flex items-start gap-3 px-4 py-3">
            {s.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : s.opcional ? (
              <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            ) : (
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{s.nombre}</p>
              <p className="text-xs text-muted-foreground">{s.para}</p>
              {!s.ok && s.faltan.length > 0 && (
                <p className="mt-1 text-xs">
                  Falta: {s.faltan.map((f) => <code key={f} className="mr-1 rounded bg-muted px-1">{f}</code>)}
                </p>
              )}
            </div>
            <span className="text-xs text-muted-foreground">{s.ok ? "Conectado" : s.opcional ? "Pendiente" : "Falta"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
