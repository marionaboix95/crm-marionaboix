"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Inbox, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Pendiente = {
  conversationId: string;
  nombre: string;
  canal: string;
  ultimoMensaje: string;
  hace: string;
  esLead: boolean;
  motivo: string;
};

const LIMITE_INICIAL = 5;

/** «Contestar mensajes pendientes»: la IA revisa quién es lead y responde a los elegidos. */
export function Pendientes({ activo, puedeActivar, alActivar }: { activo: boolean; puedeActivar: boolean; alActivar: () => void }) {
  const [lista, setLista] = useState<Pendiente[] | null>(null);
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function revisar() {
    setCargando(true);
    const r = await fetch("/api/agente/pendientes", { cache: "no-store" });
    const b = await r.json().catch(() => ({}));
    setCargando(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudieron revisar los mensajes");
    const p = (b.pendientes ?? []) as Pendiente[];
    setLista(p);
    setElegidos(new Set(p.filter((x) => x.esLead).slice(0, LIMITE_INICIAL).map((x) => x.conversationId)));
  }

  async function contestar() {
    setEnviando(true);
    // Con la IA en pausa no contestaria a nadie: se activa primero.
    if (!activo) {
      const a = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "activar" }),
      });
      const ab = await a.json().catch(() => ({}));
      if (!a.ok) {
        setEnviando(false);
        return toast.error(ab.error ?? "No se pudo activar tu IA");
      }
      alActivar();
    }
    const r = await fetch("/api/agente/pendientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...elegidos] }),
    });
    const b = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo");
    toast.success(`Tu IA está contestando a ${b.encolados} persona${b.encolados === 1 ? "" : "s"}. Lo verás en Conversaciones en un minuto.`);
    setLista(null);
  }

  function cambiar(id: string) {
    setElegidos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <div className="rounded-2xl border bg-card p-5 space-y-3">
      <div className="flex items-start gap-3">
        <Inbox className="h-5 w-5 text-primary mt-0.5 shrink-0" />
        <div className="space-y-1">
          <p className="font-medium">Contestar mensajes pendientes</p>
          <p className="text-sm text-muted-foreground">
            Tu IA revisa los mensajes de las últimas 24 horas que siguen sin respuesta, separa los posibles clientes de los
            amigos, alumnos o equipo, y contesta solo a los que tú marques. Los de más de 24 horas no los puede contestar la IA
            (es una norma de Meta): esos, a mano.
          </p>
        </div>
      </div>

      {!activo && (
        <p className="text-xs text-amber-600">
          {puedeActivar
            ? "Tu IA está en pausa. Puedes revisar los mensajes; al contestar se activará."
            : "Termina los pasos de abajo para poder activar tu IA."}
        </p>
      )}

      {!lista && (
        <Button size="sm" onClick={() => void revisar()} disabled={cargando} className="cursor-pointer">
          {cargando && <Loader2 className="h-4 w-4 animate-spin" />}
          {cargando ? "Revisando tus mensajes..." : "Revisar mensajes pendientes"}
        </Button>
      )}

      {lista && lista.length === 0 && (
        <p className="text-sm text-muted-foreground">No hay mensajes sin contestar de las últimas 24 horas.</p>
      )}

      {lista && lista.length > 0 && (
        <>
          <ul className="divide-y rounded-xl border">
            {lista.map((p) => (
              <li key={p.conversationId} className="flex items-start gap-3 p-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[var(--primary)] cursor-pointer"
                  checked={elegidos.has(p.conversationId)}
                  onChange={() => cambiar(p.conversationId)}
                  aria-label={`Contestar a ${p.nombre}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium flex flex-wrap items-center gap-2">
                    {p.nombre}
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium",
                        p.esLead ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {p.esLead ? "Posible cliente" : "No parece lead"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {p.canal === "facebook" ? "Facebook" : "Instagram"} · {p.hace}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground truncate">«{p.ultimoMensaje}»</p>
                  {p.motivo && <p className="text-xs text-muted-foreground/80">{p.motivo}</p>}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void contestar()} disabled={enviando || elegidos.size === 0 || (!activo && !puedeActivar)} className="cursor-pointer">
              {enviando && <Loader2 className="h-4 w-4 animate-spin" />}
              {activo ? "Contestar" : "Activar mi IA y contestar"} a {elegidos.size} {elegidos.size === 1 ? "persona" : "personas"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLista(null)} className="cursor-pointer">
              Cancelar
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Por defecto se marcan los {LIMITE_INICIAL} posibles clientes más recientes. Puedes marcar o desmarcar a quien quieras.
          </p>
        </>
      )}
    </div>
  );
}
