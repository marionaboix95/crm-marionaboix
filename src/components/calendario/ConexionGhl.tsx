"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Conexión con GoHighLevel: URL secreta para la acción «Webhook» de un workflow de citas. */
export function ConexionGhl() {
  const [estado, setEstado] = useState<{ conectado: boolean; ultimaCita: string | null } | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/citas/ghl", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setEstado)
      .catch(() => setEstado(null));
  }, []);

  async function pedirUrl(rotar = false) {
    if (rotar && !confirm("La URL antigua dejará de funcionar. ¿Seguro?")) return;
    const r = await fetch("/api/citas/ghl", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rotar }),
    });
    if (!r.ok) return toast.error("No se pudo generar la URL");
    setUrl((await r.json()).url);
    setEstado((e) => ({ conectado: true, ultimaCita: e?.ultimaCita ?? null }));
  }

  async function copiar() {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast.success("Copiada");
  }

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2">
        <Link2 className="size-5 text-primary" />
        <h2 className="font-semibold">Conectar con GoHighLevel</h2>
        {estado?.ultimaCita && (
          <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-600 dark:text-emerald-400">
            Recibiendo citas
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Cada vez que alguien reserve en tu calendario de GoHighLevel, la cita aparece aquí y el contacto pasa a «Agendado».
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
        <li>En GoHighLevel: Automatización → Crear workflow → disparador «Cita de cliente» (estado: reservada).</li>
        <li>Añade la acción «Webhook», método POST, y pega la URL de abajo.</li>
        <li>Guarda y publica el workflow. Haz una reserva de prueba y mira que salga aquí.</li>
      </ol>
      {url ? (
        <div className="mt-3 flex gap-2">
          <Input readOnly value={url} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          <Button size="sm" onClick={copiar}><Copy className="size-4" /> Copiar</Button>
        </div>
      ) : (
        <Button className="mt-3" size="sm" onClick={() => pedirUrl(false)}>
          {estado?.conectado ? "Ver la URL" : "Generar la URL"}
        </Button>
      )}
      {url && (
        <button className="mt-2 text-xs text-muted-foreground underline" onClick={() => pedirUrl(true)}>
          Cambiar la URL (si se ha compartido por error)
        </button>
      )}
    </section>
  );
}
