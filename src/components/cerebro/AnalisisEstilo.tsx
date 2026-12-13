"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileAudio, Loader2, ShoppingCart, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface Creditos {
  incluidosMes: number;
  usadosMes: number;
  extra: number;
  quedan: number;
}
interface Resultado {
  comoHablas: string;
  expresiones: string[];
  preguntas: string[];
  objeciones: string[];
}
interface Analisis {
  id: string;
  fecha: string;
  conversaciones: number;
  mensajes: number;
  resultado: Resultado;
}
interface Doc {
  id: string;
  nombre: string;
}

/**
 * Analisis de conversaciones: la IA lee tus mensajes reales y te propone como hablas. Muestra
 * cuantos analisis te quedan y deja comprar mas. Las transcripciones son material opcional.
 */
export function AnalisisEstilo({
  documentos,
  onCambioDocs,
  onUsarEstilo,
  onUsarPreguntas,
}: {
  documentos: Doc[];
  onCambioDocs: () => void;
  onUsarEstilo: (texto: string) => void;
  onUsarPreguntas: (texto: string) => void;
}) {
  const [creditos, setCreditos] = useState<Creditos | null>(null);
  const [ultimo, setUltimo] = useState<Analisis | null>(null);
  const [recarga, setRecarga] = useState<{ precio: number; disponible: boolean } | null>(null);
  const [propuesta, setPropuesta] = useState("");
  const [analizando, setAnalizando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/cerebro/analisis", { cache: "no-store" });
    if (!r.ok) return;
    const d = await r.json();
    setCreditos(d.creditos);
    setUltimo(d.ultimo);
    setRecarga(d.recarga);
    if (d.ultimo) setPropuesta(d.ultimo.resultado.comoHablas);
  }, []);
  useEffect(() => {
    void cargar();
    if (new URLSearchParams(window.location.search).get("recarga") === "ok") toast.success("¡Listo! Ya tienes tu análisis extra.");
  }, [cargar]);

  async function analizar() {
    setAnalizando(true);
    const r = await fetch("/api/cerebro/analisis", { method: "POST" });
    const b = await r.json().catch(() => ({}));
    setAnalizando(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo analizar");
    setUltimo(b.analisis);
    setPropuesta(b.analisis.resultado.comoHablas);
    setCreditos(b.creditos);
    toast.success("Análisis listo. Revísalo y añádelo a tu cerebro.");
  }

  async function comprar() {
    const r = await fetch("/api/billing/recarga", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cantidad: 1 }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok || !b.url) return toast.error(b.error ?? "No se pudo abrir el pago");
    window.location.assign(b.url);
  }

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setSubiendo(true);
    for (const archivo of Array.from(archivos)) {
      const form = new FormData();
      form.append("archivo", archivo);
      form.append("uso", "estilo");
      const r = await fetch("/api/cerebro/documentos", { method: "POST", body: form });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) toast.error(`${archivo.name}: ${b.error ?? "no se pudo subir"}`);
      else toast.success(`${archivo.name}: listo para el próximo análisis`);
    }
    setSubiendo(false);
    if (entrada.current) entrada.current.value = "";
    onCambioDocs();
  }

  async function borrar(id: string) {
    const r = await fetch(`/api/cerebro/documentos/${id}`, { method: "DELETE" });
    if (!r.ok) return toast.error("No se pudo borrar");
    onCambioDocs();
  }

  const r = ultimo?.resultado;
  const textoPreguntas = r
    ? [
        r.preguntas.length ? `Preguntas frecuentes:\n${r.preguntas.map((p) => `- ${p}`).join("\n")}` : "",
        r.objeciones.length ? `Dudas y objeciones habituales:\n${r.objeciones.map((p) => `- ${p}`).join("\n")}` : "",
      ].filter(Boolean).join("\n\n")
    : "";

  return (
    <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <Sparkles className="h-5 w-5 text-primary mt-0.5" />
        <div className="flex-1 min-w-[200px]">
          <p className="font-medium">Analiza tus conversaciones</p>
          <p className="text-sm text-muted-foreground">
            En un par de minutos la IA lee tus mensajes reales de Instagram y Facebook y te propone cómo hablas, tus
            expresiones y las preguntas que más te hacen. Tú lo revisas antes de guardarlo.
          </p>
        </div>
        {creditos && (
          <span className={cn("rounded-full px-3 py-1 text-xs font-semibold tabular-nums", creditos.quedan > 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
            {creditos.incluidosMes === 0
              ? creditos.extra > 0
                ? `Tienes ${creditos.extra} extra`
                : "Tu plan no incluye análisis"
              : `Te quedan ${Math.max(0, creditos.incluidosMes - creditos.usadosMes)} de ${creditos.incluidosMes} este mes${creditos.extra > 0 ? ` + ${creditos.extra} extra` : ""}`}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {creditos && creditos.quedan > 0 ? (
          <Button onClick={analizar} disabled={analizando} className="cursor-pointer">
            {analizando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {analizando ? "Analizando tus conversaciones..." : "Analizar mis conversaciones"}
          </Button>
        ) : (
          recarga && (
            <Button onClick={comprar} disabled={!recarga.disponible} className="cursor-pointer">
              <ShoppingCart className="h-4 w-4" /> Comprar 1 análisis más · {recarga.precio} €
            </Button>
          )
        )}
        {creditos && creditos.quedan === 0 && recarga && !recarga.disponible && (
          <span className="text-xs text-muted-foreground self-center">Las recargas se activan muy pronto.</span>
        )}
      </div>

      {r && (
        <div className="space-y-2 rounded-lg border bg-card p-3">
          <p className="text-xs text-muted-foreground">
            Propuesta del {new Date(ultimo!.fecha).toLocaleDateString("es-ES")} · {ultimo!.conversaciones} conversaciones, {ultimo!.mensajes} mensajes tuyos
          </p>
          <Textarea value={propuesta} onChange={(e) => setPropuesta(e.target.value)} rows={8} className="text-[13px] leading-relaxed" />
          {r.expresiones.length > 0 && (
            <p className="text-xs text-muted-foreground">Tus expresiones: {r.expresiones.map((x) => `«${x}»`).join(" · ")}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => { onUsarEstilo(propuesta); toast.success("Añadido. Pulsa Guardar para que la IA lo use."); }} className="cursor-pointer">
              Añadir a cómo habla tu IA
            </Button>
            {textoPreguntas && (
              <Button size="sm" variant="outline" onClick={() => { onUsarPreguntas(textoPreguntas); toast.success("Preguntas añadidas a Tu negocio. Pulsa Guardar."); }} className="cursor-pointer">
                Añadir {r.preguntas.length + r.objeciones.length} preguntas y objeciones a Tu negocio
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="border-t pt-3 space-y-2">
        <p className="text-sm font-medium">Material adicional (opcional)</p>
        <p className="text-xs text-muted-foreground">
          Sube transcripciones de tus llamadas o conversaciones (de Fathom, Zoom, Meet...) en texto, PDF o Word. Se usan en el
          próximo análisis para ver cómo te expresas y las palabras que usas; no se guardan los datos de nadie en el cerebro.
        </p>
        <input ref={entrada} type="file" multiple accept=".pdf,.docx,.txt,.md,.csv" className="hidden" onChange={(e) => subir(e.target.files)} />
        <Button size="sm" variant="outline" onClick={() => entrada.current?.click()} disabled={subiendo} className="cursor-pointer">
          {subiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Subir transcripciones
        </Button>
        {documentos.length > 0 && (
          <ul className="space-y-1">
            {documentos.map((d) => (
              <li key={d.id} className="flex items-center gap-2 text-xs">
                <FileAudio className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="flex-1 truncate">{d.nombre}</span>
                <button type="button" onClick={() => borrar(d.id)} className="text-muted-foreground hover:text-destructive cursor-pointer" aria-label={`Borrar ${d.nombre}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
