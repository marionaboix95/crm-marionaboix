"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BadgeEuro } from "lucide-react";
import { toast } from "sonner";

/** «Marcar como pagado»: ventas que no pasan por Hotmart, Stripe ni GHL (transferencia, Sequra, plazos). */
export function MarcarPagado({ contactId }: { contactId: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [importe, setImporte] = useState("");
  const [producto, setProducto] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const r = await fetch("/api/ventas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contactId, importe, producto }),
    });
    setGuardando(false);
    if (!r.ok) return toast.error((await r.json().catch(() => null))?.error ?? "No se pudo guardar");
    toast.success("Venta apuntada");
    setAbierto(false);
    setImporte("");
    setProducto("");
    router.refresh();
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted">
        <BadgeEuro className="h-4 w-4 text-amber-600" /> Marcar como pagado
      </button>
    );
  }
  return (
    <form onSubmit={guardar} className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
      <label className="text-xs text-muted-foreground">
        Importe (€)
        <input autoFocus required inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} placeholder="1.497" className="mt-0.5 block w-28 rounded-md border bg-background px-2 py-1 text-sm text-foreground" />
      </label>
      <label className="text-xs text-muted-foreground">
        Producto (opcional)
        <input value={producto} onChange={(e) => setProducto(e.target.value)} placeholder="Programa 3 meses" className="mt-0.5 block w-48 rounded-md border bg-background px-2 py-1 text-sm text-foreground" />
      </label>
      <button disabled={guardando} className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">Guardar</button>
      <button type="button" onClick={() => setAbierto(false)} className="text-xs text-muted-foreground underline">Cancelar</button>
    </form>
  );
}
