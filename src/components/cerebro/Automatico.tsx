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
    reglas: Regla[];
    limite: number;
    enviados30: number;
    ultimos: Array<{ autor: string | null; texto: string | null; estado: string; fecha: string }>;
  };
}

interface Regla {
  id: string;
  palabra: string;
  mensaje: string;
  documentoUrl: string | null;
}

/** Una palabra clave: se edita y se guarda sola. */
function FilaPalabra({
  regla,
  porDefecto,
  editable,
  onGuardado,
  onCancelar,
}: {
  regla: Regla | null;
  porDefecto: string;
  editable: boolean;
  onGuardado: () => void;
  onCancelar?: () => void;
}) {
  const [palabra, setPalabra] = useState(regla?.palabra ?? "");
  const [mensaje, setMensaje] = useState(regla?.mensaje ?? "");
  const [conDoc, setConDoc] = useState(Boolean(regla?.documentoUrl));
  const [url, setUrl] = useState(regla?.documentoUrl ?? "");
  const [abierta, setAbierta] = useState(!regla);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(cuerpo: object, ok: string) {
    setOcupado(true);
    const r = await fetch("/api/cerebro/automatico", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    setOcupado(false);
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(b.error ?? "No se pudo guardar");
    toast.success(ok);
    setAbierta(false);
    onGuardado();
  }

  if (regla && !abierta) {
    return (
      <div className="flex items-start gap-2 rounded-lg border px-3 py-2 text-sm">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{regla.palabra}</p>
          <p className="truncate text-xs text-muted-foreground">{regla.mensaje || porDefecto}</p>
          {regla.documentoUrl && <p className="truncate text-xs text-primary">📎 {regla.documentoUrl}</p>}
        </div>
        {editable && (
          <>
            <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => setAbierta(true)}>
              Editar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="cursor-pointer text-destructive"
              onClick={() => confirm(`¿Borrar la palabra ${regla.palabra}?`) && void enviar({ borrarRegla: regla.id }, "Palabra borrada")}
            >
              Borrar
            </Button>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-lg border border-primary/40 bg-muted/20 p-3 text-sm">
      <label className="block space-y-1">
        <span className="font-medium">Palabra clave</span>
        <Input value={palabra} onChange={(e) => setPalabra(e.target.value)} placeholder="Ej. INFO" maxLength={40} />
      </label>
      <label className="block space-y-1">
        <span className="font-medium">Mensaje privado</span>
        <Textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={3} maxLength={900} placeholder={porDefecto} />
        <span className="text-xs text-muted-foreground">Usa {"{nombre}"} para poner su nombre. Termina con una pregunta para que conteste.</span>
      </label>
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={conDoc} onChange={(e) => setConDoc(e.target.checked)} />
        Enviar también un documento (lead magnet) · opcional
      </label>
      {conDoc && (
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Enlace del documento (Drive, Canva, Notion, web...)" />
      )}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={ocupado || !palabra.trim()}
          className="cursor-pointer"
          onClick={() =>
            void enviar({ regla: { id: regla?.id, palabra, mensaje, documentoUrl: conDoc ? url : "" } }, regla ? "Palabra guardada" : "Palabra añadida")
          }
        >
          {ocupado && <Loader2 className="h-4 w-4 animate-spin" />} Guardar
        </Button>
        <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => (regla ? setAbierta(false) : onCancelar?.())}>
          Cancelar
        </Button>
      </div>
    </div>
  );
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
  const [guardando, setGuardando] = useState(false);
  const [anadiendo, setAnadiendo] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/cerebro/automatico", { cache: "no-store" });
    if (!r.ok) return;
    const x: Datos = await r.json();
    setD(x);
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
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm font-medium">
              Palabras clave <span className="text-muted-foreground">({c.reglas.length} de {c.limite})</span>
            </span>
            {editable && !anadiendo && c.reglas.length < c.limite && (
              <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => setAnadiendo(true)}>
                + Añadir palabra
              </Button>
            )}
          </div>
          {c.reglas.length === 0 && !anadiendo && (
            <p className="text-xs text-muted-foreground">Todavía no hay palabras. Añade la primera: por ejemplo INFO.</p>
          )}
          {c.reglas.map((r) => (
            <FilaPalabra key={r.id} regla={r} porDefecto={c.porDefecto} editable={editable} onGuardado={() => void cargar()} />
          ))}
          {anadiendo && (
            <FilaPalabra
              regla={null}
              porDefecto={c.porDefecto}
              editable={editable}
              onGuardado={() => {
                setAnadiendo(false);
                void cargar();
              }}
              onCancelar={() => setAnadiendo(false)}
            />
          )}
          {c.reglas.length >= c.limite && (
            <p className="text-xs text-muted-foreground">Has llegado al máximo de palabras de tu plan. Para añadir más, mejora tu plan en «Mi plan».</p>
          )}
        </div>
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
