"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, Loader2, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * Modo supervisado: la respuesta que la IA quiere enviar en esta conversacion, para
 * enviarla tal cual, editarla o descartarla.
 */
export function BorradorIA({ conversationId }: { conversationId: string }) {
  const [borrador, setBorrador] = useState<{ id: string; texto: string } | null>(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch(`/api/conversations/${conversationId}/borrador`, { cache: "no-store" });
    if (!r.ok) return;
    const d = await r.json();
    setBorrador(d.borrador);
    setTexto(d.borrador?.texto ?? "");
  }, [conversationId]);

  useEffect(() => {
    void cargar();
    const t = setInterval(cargar, 15_000);
    window.addEventListener("conversations:refresh", cargar);
    return () => {
      clearInterval(t);
      window.removeEventListener("conversations:refresh", cargar);
    };
  }, [cargar]);

  async function resolver(accion: "enviar" | "descartar") {
    setOcupado(true);
    const r = await fetch(`/api/conversations/${conversationId}/borrador`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion, texto }),
    });
    const b = await r.json().catch(() => ({}));
    setOcupado(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo");
    toast.success(accion === "enviar" ? "Enviado" : "Descartado");
    setBorrador(null);
    window.dispatchEvent(new Event("conversations:refresh"));
  }

  if (!borrador) return null;
  return (
    <div className="mx-3 mb-2 rounded-xl border border-primary/40 bg-primary/5 p-3 space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
        <Eye className="h-3.5 w-3.5" /> Respuesta de tu IA esperando revisión (modo supervisado)
      </p>
      <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} className="text-sm bg-background" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => resolver("enviar")} disabled={ocupado || !texto.trim()} className="cursor-pointer">
          {ocupado ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {texto.trim() === borrador.texto ? "Enviar" : "Enviar editado"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => resolver("descartar")} disabled={ocupado} className="cursor-pointer">
          <Trash2 className="h-4 w-4" /> Descartar
        </Button>
      </div>
    </div>
  );
}
