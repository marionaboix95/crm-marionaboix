"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface Alta {
  email: string;
  nombre: string | null;
  plan: string;
  creadaEn: string;
}

/** Pagos desde la web sin cuenta creada: para escribirles y que terminen el alta. */
export function AltasPendientes() {
  const [altas, setAltas] = useState<Alta[]>([]);
  useEffect(() => {
    fetch("/api/admin/altas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { altas: [] }))
      .then((d) => setAltas(d.altas ?? []))
      .catch(() => {});
  }, []);
  if (altas.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
      <p className="font-medium flex items-center gap-2 text-sm">
        <Clock className="h-4 w-4" />
        Han pagado en la web pero aun no han creado su cuenta ({altas.length})
      </p>
      <ul className="text-sm space-y-1">
        {altas.map((a) => (
          <li key={a.email + a.creadaEn} className="flex flex-wrap gap-x-3">
            <span className="font-medium">{a.nombre || a.email}</span>
            <span className="text-muted-foreground">{a.email}</span>
            <span className="text-muted-foreground">Plan {a.plan}</span>
            <span className="text-muted-foreground">{new Date(a.creadaEn).toLocaleDateString("es")}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Su enlace para crear la cuenta les llega al volver del pago; si lo perdieron, crea tu el usuario con
        «Nuevo usuario» y ponle el plan.
      </p>
    </div>
  );
}
