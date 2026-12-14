"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

interface Opcion { id: string; name: string; email: string | null; phone: string | null }

/** Buscador de contacto para unir una venta «sin asignar». */
export function AsignarVenta({ ventaId, sugerencia }: { ventaId: string; sugerencia: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState(sugerencia);
  const [opciones, setOpciones] = useState<Opcion[]>([]);

  useEffect(() => {
    if (!abierto || q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/contacts?search=${encodeURIComponent(q.trim())}`);
      if (r.ok) setOpciones(((await r.json()) as Opcion[]).slice(0, 8));
    }, 250);
    return () => clearTimeout(t);
  }, [q, abierto]);

  async function asignar(contactId: string) {
    const r = await fetch(`/api/ventas/${ventaId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contactId }) });
    if (!r.ok) return toast.error("No se pudo unir la venta");
    toast.success("Venta unida a su contacto");
    setAbierto(false);
    router.refresh();
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
        Unir a un contacto
      </button>
    );
  }
  return (
    <div className="w-full space-y-1.5 sm:w-72">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o correo" className="w-full rounded-md border bg-background px-2 py-1 text-sm" />
      {opciones.map((o) => (
        <button key={o.id} type="button" onClick={() => asignar(o.id)} className="block w-full rounded-md border px-2 py-1 text-left text-xs hover:bg-muted">
          <span className="font-medium">{o.name}</span> <span className="text-muted-foreground">{o.email ?? o.phone ?? ""}</span>
        </button>
      ))}
      <button type="button" onClick={() => setAbierto(false)} className="text-xs text-muted-foreground underline">Cancelar</button>
    </div>
  );
}
