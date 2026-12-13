"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Eye, Loader2, MessageCircleReply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Datos {
  supervisado: boolean;
  comentarios: {
    activos: boolean;
    palabras: string;
    mensaje: string;
    porDefecto: string;
    enviados30: number;
    ultimos: Array<{ autor: string | null; texto: string | null; estado: string; fecha: string }>;
  };
}

function Interruptor({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("shrink-0 inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed", on ? "bg-primary" : "bg-muted")}
    >
      <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform", on ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}

/** Modo supervisado y comentario a mensaje privado, en el Cerebro. */
export function Automatico({ editable }: { editable: boolean }) {
  const [d, setD] = useState<Datos | null>(null);
  const [palabras, setPalabras] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/cerebro/automatico", { cache: "no-store" });
    if (!r.ok) return;
    const x: Datos = await r.json();
    setD(x);
    setPalabras(x.comentarios.palabras);
    setMensaje(x.comentarios.mensaje);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function guardar(cuerpo: object, ok: string) {
    setGuardando(true);
    const r = await fetch("/api/cerebro/automatico", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    setGuardando(false);
    if (!r.ok) return toast.error("No se pudo guardar");
    toast.success(ok);
    void cargar();
  }

  if (!d) return null;
  const c = d.comentarios;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section id="supervisado" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-2 scroll-mt-20">
        <div className="flex items-start gap-3">
          <Eye className="h-5 w-5 text-primary mt-0.5" />
          <div className="flex-1">
            <h2 className="font-semibold">Modo supervisado</h2>
            <p className="text-sm text-muted-foreground">
              Ideal para los primeros días: la IA prepara cada respuesta, pero no la envía hasta que tú (o tu equipo) la apruebas, la
              editas o la descartas desde la conversación. Te avisamos cuando haya respuestas esperando.
            </p>
          </div>
          <Interruptor
            on={d.supervisado}
            disabled={!editable || guardando}
            label="Modo supervisado"
            onClick={() => guardar({ supervisado: !d.supervisado }, d.supervisado ? "Modo supervisado desactivado: la IA contesta sola" : "Modo supervisado activado")}
          />
        </div>
        <p className="text-xs text-muted-foreground">Recuerda: Meta solo deja responder en las 24 horas siguientes al último mensaje de la persona.</p>
      </section>

      <section id="comentarios" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3 scroll-mt-20">
        <div className="flex items-start gap-3">
          <MessageCircleReply className="h-5 w-5 text-primary mt-0.5" />
          <div className="flex-1">
            <h2 className="font-semibold">Comentario a mensaje privado</h2>
            <p className="text-sm text-muted-foreground">
              Cuando alguien comenta un post o un reel tuyo, le escribimos por privado con la respuesta oficial de Meta (una por
              comentario, en los 7 días siguientes). Si contesta, sigue tu setter de IA.
            </p>
          </div>
          <Interruptor
            on={c.activos}
            disabled={!editable || guardando}
            label="Comentario a mensaje privado"
            onClick={() => guardar({ comentarios: { activos: !c.activos } }, c.activos ? "Comentario a mensaje privado desactivado" : "Comentario a mensaje privado activado")}
          />
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Palabras clave (separadas por comas)</span>
          <Input value={palabras} onChange={(e) => setPalabras(e.target.value)} readOnly={!editable} placeholder="INFO, GUÍA, QUIERO" />
          <span className="text-xs text-muted-foreground">Vacío = a cualquiera que comente.</span>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">Mensaje privado</span>
          <Textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} readOnly={!editable} rows={3} maxLength={900} placeholder={c.porDefecto} />
          <span className="text-xs text-muted-foreground">Usa {"{nombre}"} para poner su nombre. Termina con una pregunta para que conteste.</span>
        </label>
        {editable && (
          <Button size="sm" variant="outline" disabled={guardando} onClick={() => guardar({ comentarios: { palabras, mensaje } }, "Guardado")} className="cursor-pointer">
            {guardando && <Loader2 className="h-4 w-4 animate-spin" />} Guardar
          </Button>
        )}
        <p className="text-xs text-muted-foreground">Últimos 30 días: {c.enviados30} mensajes privados enviados.</p>
        <p className="text-xs text-muted-foreground">
          ¿Quieres regalar una guía o un documento a quien comente una palabra? Créalo en{" "}
          <Link href="/campanas" className="font-medium text-primary underline underline-offset-2">
            Palabras clave
          </Link>
          : esas palabras van antes que esta regla.
        </p>
      </section>
    </div>
  );
}
