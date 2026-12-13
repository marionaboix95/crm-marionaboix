"use client";

import { useEffect, useState } from "react";
import { Eye } from "lucide-react";

/**
 * Franja arriba cuando una administradora de la plataforma mira por dentro la cuenta de
 * un cliente: solo lectura, con un boton para volver al panel de administradora.
 */
export function AvisoVista() {
  const [cuenta, setCuenta] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/team/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => vivo && d?.member?.vistaAdministradora && setCuenta(d.nombreCuenta ?? "esta cuenta"))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  async function salir() {
    await fetch("/api/admin/ver-cuenta", { method: "DELETE" }).catch(() => {});
    window.location.assign("/admin");
  }

  if (!cuenta) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm text-amber-900 dark:text-amber-200">
      <Eye className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        Estás viendo <strong>{cuenta}</strong> como administradora, en solo lectura: no se puede cambiar ni enviar nada.
      </span>
      <button type="button" onClick={salir} className="rounded-md border border-amber-600/40 bg-background px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-muted">
        Salir y volver al panel
      </button>
    </div>
  );
}
