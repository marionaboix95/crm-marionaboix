"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Brain,
  CheckCircle2,
  Circle,
  FileText,
  FlaskConical,
  History,
  Loader2,
  MessageCircleHeart,
  Store,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";
import { AnalisisEstilo } from "./AnalisisEstilo";
import { Seguimientos } from "./Seguimientos";
import { IdiomaIA } from "./IdiomaIA";
import { EnlacesExtra } from "./EnlacesExtra";
import { Automatico } from "./Automatico";
import { AjustarInstrucciones } from "./AjustarInstrucciones";
import { Input } from "@/components/ui/input";

interface Documento {
  id: string;
  nombre: string;
  caracteres: number;
  activo: boolean;
  uso?: string;
  objetivo?: "call_setting" | "closing" | null;
  createdAt: string;
}

type Objetivo = "call_setting" | "closing" | "ambos";

interface Datos {
  objetivo: Objetivo;
  objetivos: Record<Objetivo, { titulo: string; nota: string }>;
  objetivosPermitidos: 1 | 2;
  enlaceSetting: string;
  enlaceClosing: string;
  reglasObjetivo: string;
  esOriginal: boolean;
  instrucciones: string;
  instruccionesActuales: string;
  instruccionesSetting: string;
  instruccionesClosing: string;
  bases: { call_setting: string; closing: string };
  correcciones: Array<{ id: string; objetivo: "call_setting" | "closing"; texto: string; fecha: string }>;
  negocio: string;
  actualizado: string | null;
  documentos: Documento[];
  historial: Array<{ id: string; fecha: string }>;
  puedeEditar: boolean;
  limite: number;
}

const PLANTILLA_NEGOCIO = `Que vendo (producto o servicio):

A quien ayudo (cliente ideal):

Precio o rango de precios (o "no se dan precios por chat"):

Como se compra / siguiente paso (llamada, formulario, enlace):

Enlace para agendar:

Horarios y zona horaria:

Preguntas frecuentes (pregunta y respuesta):
- 
- 

Lo que NUNCA hay que decir o prometer:
`;

const IDEAS_INSTRUCCIONES = [
  { titulo: "Nombre", texto: "Te llamas [nombre] y eres parte del equipo de [negocio]." },
  { titulo: "Tono", texto: "Habla cercano y natural, como una persona por WhatsApp: mensajes cortos, sin parecer un robot." },
  { titulo: "Preguntas", texto: "Haz una sola pregunta por mensaje y escucha antes de proponer nada." },
  { titulo: "Precios", texto: "Si preguntan el precio, explica que depende de su caso y que se ve en la llamada." },
  { titulo: "Si no sabes", texto: "Si no sabes algo, di que lo consultas con el equipo. Nunca inventes datos." },
];

function Paso({ hecho, numero, titulo }: { hecho: boolean; numero: number; titulo: string }) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs sm:text-sm",
        hecho ? "border-emerald-500/30 bg-emerald-500/5" : "bg-card"
      )}
    >
      {hecho ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
      ) : (
        <Circle className="h-4 w-4 text-muted-foreground shrink-0" />
      )}
      <span className="truncate">
        <span className="font-medium">{numero}.</span> {titulo}
      </span>
    </div>
  );
}

export function CerebroEditor() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [instrucciones, setInstrucciones] = useState("");
  const [instrSetting, setInstrSetting] = useState("");
  const [instrClosing, setInstrClosing] = useState("");
  const [pestana, setPestana] = useState<"general" | "setting" | "closing" | "aprendido">("general");
  const [generando, setGenerando] = useState<"call_setting" | "closing" | null>(null);
  // «Volver atrás»: las 3 versiones anteriores de cada parte (se guardan en este navegador).
  type Parte = "general" | "setting" | "closing";
  const [atras, setAtras] = useState<Record<Parte, string[]>>(() => {
    try {
      return { general: [], setting: [], closing: [], ...JSON.parse(localStorage.getItem("cerebro-volver-atras") ?? "{}") };
    } catch {
      return { general: [], setting: [], closing: [] };
    }
  });
  const textoDe = (p: Parte) => (p === "setting" ? instrSetting : p === "closing" ? instrClosing : instrucciones);
  const ponerTexto = (p: Parte, t: string) => (p === "setting" ? setInstrSetting(t) : p === "closing" ? setInstrClosing(t) : setInstrucciones(t));
  function guardarAtras(siguiente: Record<Parte, string[]>) {
    setAtras(siguiente);
    try {
      localStorage.setItem("cerebro-volver-atras", JSON.stringify(siguiente));
    } catch {
      // sin almacenamiento: vale solo en esta pestaña
    }
  }
  /** Cambia una parte de golpe (IA, fusionar, base...) guardando la versión anterior para volver atrás. */
  function cambiarParte(p: Parte, nuevo: string) {
    const actual = textoDe(p);
    if (actual === nuevo) return;
    guardarAtras({ ...atras, [p]: [actual, ...atras[p]].slice(0, 3) });
    ponerTexto(p, nuevo);
  }
  function volverAtras(p: Parte) {
    const [anterior, ...resto] = atras[p];
    if (anterior === undefined) return;
    guardarAtras({ ...atras, [p]: resto });
    ponerTexto(p, anterior);
    toast.success("Has vuelto a la versión anterior. Pulsa Guardar para dejarla así.");
  }
  const [propuesta, setPropuesta] = useState<{ obj: "call_setting" | "closing"; texto: string; docs: number } | null>(null);
  const [negocio, setNegocio] = useState("");
  const [objetivo, setObjetivo] = useState<Objetivo>("call_setting");
  const [enlaceSetting, setEnlaceSetting] = useState("");
  const [enlaceClosing, setEnlaceClosing] = useState("");
  const [reglas, setReglas] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/cerebro", { cache: "no-store" });
    if (!r.ok) {
      toast.error("No se pudo cargar el cerebro");
      return;
    }
    const d: Datos = await r.json();
    setDatos(d);
    setInstrucciones(d.instrucciones || d.instruccionesActuales);
    setInstrSetting(d.instruccionesSetting ?? "");
    setInstrClosing(d.instruccionesClosing ?? "");
    setNegocio(d.negocio);
    setObjetivo(d.objetivo);
    setEnlaceSetting(d.enlaceSetting);
    setEnlaceClosing(d.enlaceClosing);
    setReglas(d.reglasObjetivo);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const cambios =
    datos !== null &&
    (instrucciones !== (datos.instrucciones || datos.instruccionesActuales) ||
      instrSetting !== (datos.instruccionesSetting ?? "") ||
      instrClosing !== (datos.instruccionesClosing ?? "") ||
      negocio !== datos.negocio ||
      objetivo !== datos.objetivo ||
      enlaceSetting !== datos.enlaceSetting ||
      enlaceClosing !== datos.enlaceClosing ||
      reglas !== datos.reglasObjetivo);

  async function guardar() {
    setGuardando(true);
    const r = await fetch("/api/cerebro", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instrucciones,
        negocio,
        objetivo,
        enlaceSetting,
        enlaceClosing,
        reglasObjetivo: reglas,
        instruccionesSetting: instrSetting,
        instruccionesClosing: instrClosing,
      }),
    });
    setGuardando(false);
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo guardar");
    // Lo que había guardado antes queda en «Volver atrás» (por si alguien se equivoca).
    if (datos) {
      const antes: Record<Parte, string> = {
        general: datos.instrucciones || datos.instruccionesActuales,
        setting: datos.instruccionesSetting ?? "",
        closing: datos.instruccionesClosing ?? "",
      };
      const siguiente = { ...atras };
      (["general", "setting", "closing"] as Parte[]).forEach((p) => {
        if (antes[p] !== textoDe(p) && atras[p][0] !== antes[p]) siguiente[p] = [antes[p], ...atras[p]].slice(0, 3);
      });
      guardarAtras(siguiente);
    }
    toast.success("Guardado. La IA ya responde con esto.");
    void cargar();
  }

  async function subir(archivos: FileList | null, objetivoDoc: "call_setting" | "closing" | null = null) {
    if (!archivos?.length) return;
    setSubiendo(true);
    for (const archivo of Array.from(archivos)) {
      const form = new FormData();
      form.append("archivo", archivo);
      if (objetivoDoc) form.append("objetivo", objetivoDoc);
      const r = await fetch("/api/cerebro/documentos", { method: "POST", body: form });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) toast.error(`${archivo.name}: ${body.error ?? "no se pudo subir"}`);
      else toast.success(body.recortado ? `${archivo.name}: subido (era muy largo, se uso el principio)` : `${archivo.name}: listo`);
    }
    setSubiendo(false);
    void cargar();
    if (objetivoDoc && editable) void generar(objetivoDoc);
  }

  async function cambiarDoc(doc: Documento, accion: "activar" | "borrar") {
    const r =
      accion === "borrar"
        ? await fetch(`/api/cerebro/documentos/${doc.id}`, { method: "DELETE" })
        : await fetch(`/api/cerebro/documentos/${doc.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ activo: !doc.activo }),
          });
    if (!r.ok) return toast.error("No se pudo cambiar el documento");
    void cargar();
  }

  /** La IA lee los documentos de ese objetivo y propone el paso a paso (no se guarda solo). */
  async function generar(obj: "call_setting" | "closing") {
    setGenerando(obj);
    setPestana(obj === "closing" ? "closing" : "setting");
    toast.info("Leyendo tus documentos… tarda un minuto");
    try {
      const r = await fetch("/api/cerebro/generar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ objetivo: obj }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(b.error ?? "No se pudo leer");
      setPropuesta({ obj, texto: b.texto, docs: b.documentos });
      toast.success("Propuesta lista: elige si sustituye a lo que tienes o se añade al final.");
    } finally {
      setGenerando(null);
    }
  }

  async function borrarCorreccion(id: string) {
    if (!confirm("¿Borrar esta corrección? La IA dejará de tenerla en cuenta.")) return;
    const r = await fetch("/api/cerebro", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ borrarCorreccion: id }) });
    if (!r.ok) return toast.error("No se pudo borrar");
    void cargar();
  }

  async function objetivoDoc(doc: Documento, valor: string) {
    const r = await fetch(`/api/cerebro/documentos/${doc.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objetivo: valor === "todo" ? null : valor }),
    });
    if (!r.ok) return toast.error("No se pudo cambiar");
    toast.success("Guardado");
    void cargar();
  }

  async function restaurar(id: string) {
    const r = await fetch("/api/cerebro", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurar: id }),
    });
    if (!r.ok) return toast.error("No se pudo restaurar");
    toast.success("Versión restaurada");
    setVerHistorial(false);
    void cargar();
  }

  if (!datos) {
    return <p className="text-sm text-muted-foreground">Cargando el cerebro...</p>;
  }

  const editable = datos.puedeEditar;
  const docsNegocio = datos.documentos.filter((d) => d.uso !== "estilo");
  const docsActivos = docsNegocio.filter((d) => d.activo).length;

  return (
    <div className="space-y-6 pb-24">
      <PageHeader
        title="Cerebro de tu IA"
        subtitle="Lo que tu IA sabe y como habla. Cuanto mejor lo rellenes, mejor vende."
      />

      <div className="grid grid-cols-3 gap-2">
        <Paso numero={1} titulo="Como habla" hecho={!datos.esOriginal || Boolean(datos.instrucciones.trim())} />
        <Paso numero={2} titulo="Tu negocio" hecho={Boolean(datos.negocio.trim())} />
        <Paso numero={3} titulo="Documentos" hecho={docsActivos > 0} />
      </div>

      {!editable && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Solo la administradora de la cuenta puede cambiar el cerebro.
        </p>
      )}

      <IdiomaIA editable={editable} />

      {/* Objetivo */}
      <section className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3">
        <div>
          <h2 className="font-semibold">Objetivo de tu IA</h2>
          <p className="text-sm text-muted-foreground">
            A que llamada lleva cada conversacion.{" "}
            {datos.esOriginal
              ? "En tu cuenta lo marcan tus propias instrucciones."
              : "Tu IA usa la estrategia de setting de Settervia de base; lo que escribas abajo la completa."}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(Object.keys(datos.objetivos) as Objetivo[]).map((clave) => {
            const o = datos.objetivos[clave];
            const elegido = objetivo === clave;
            const bloqueado = clave === "ambos" && datos.objetivosPermitidos < 2;
            return (
              <button
                key={clave}
                type="button"
                disabled={!editable}
                onClick={() =>
                  bloqueado
                    ? toast.message("Usar las dos llamadas a la vez es de los planes Pro y Premium.", {
                        action: { label: "Ver planes", onClick: () => window.location.assign("/plan") },
                      })
                    : setObjetivo(clave)
                }
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors cursor-pointer disabled:cursor-default",
                  elegido ? "border-primary bg-primary/10 ring-1 ring-primary" : "hover:bg-muted/60"
                )}
              >
                <p className="flex items-center gap-2 font-medium text-sm">
                  {elegido ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
                  {o.titulo}
                  {bloqueado && <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-700 dark:text-amber-400">Pro</span>}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{o.nota}</p>
              </button>
            );
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {objetivo !== "closing" && (
            <label className="space-y-1 text-sm">
              <span className="font-medium">Enlace para reservar la llamada de conocimiento</span>
              <Input value={enlaceSetting} onChange={(e) => setEnlaceSetting(e.target.value)} readOnly={!editable} placeholder="https://..." />
            </label>
          )}
          {objetivo !== "call_setting" && (
            <label className="space-y-1 text-sm">
              <span className="font-medium">Enlace para reservar la llamada de venta</span>
              <Input value={enlaceClosing} onChange={(e) => setEnlaceClosing(e.target.value)} readOnly={!editable} placeholder="https://..." />
            </label>
          )}
        </div>
        {objetivo === "ambos" && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium">¿Cuándo lleva a cada llamada?</span>
            <Textarea
              value={reglas}
              onChange={(e) => setReglas(e.target.value)}
              readOnly={!editable}
              rows={3}
              maxLength={2000}
              placeholder="Ej: si ya factura más de 3.000 € al mes o ha invertido antes en formación, a la llamada de venta. Si no, a la de conocimiento."
            />
          </label>
        )}
        <EnlacesExtra editable={editable} />
      </section>

      <Seguimientos editable={editable} />

      <Automatico editable={editable} />

      {/* 1. Instrucciones */}
      <section id="estilo" className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3 scroll-mt-20">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary shrink-0">
            <MessageCircleHeart className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-semibold">1. Instrucciones de tu IA{datos.esOriginal ? "" : " (opcional)"}</h2>
            <p className="text-sm text-muted-foreground">
              {datos.esOriginal
                ? "Cómo habla (siempre) y el paso a paso de cómo lleva cada conversación: una pestaña para call setting y otra para closing. Escríbele como si formaras a una persona nueva del equipo."
                : "Lo que quieras que haga distinto o ademas de la estrategia base: su nombre, tu tono, palabras que usas, lo que no puede decir nunca."}
            </p>
          </div>
        </div>
        {editable && (
          <div className="flex flex-wrap gap-1.5">
            {IDEAS_INSTRUCCIONES.map((idea) => (
              <button
                key={idea.titulo}
                type="button"
                onClick={() => cambiarParte("general", instrucciones.trim() ? `${instrucciones.trim()}\n${idea.texto}` : idea.texto)}
                className="rounded-full border px-2.5 py-1 text-xs hover:bg-muted cursor-pointer"
              >
                + {idea.titulo}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
          {(
            [
              ["general", "Cómo habla (siempre)"],
              ["setting", "Instrucciones call setting"],
              ["closing", "Instrucciones closing"],
              ["aprendido", `Aprendido en el simulador (${datos.correcciones?.length ?? 0})`],
            ] as const
          ).map(([v, t]) => (
            <button
              key={v}
              type="button"
              onClick={() => setPestana(v)}
              className={cn(
                "cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium",
                pestana === v ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {pestana === "general" && "Cómo hablas, tus frases y lo que no puede hacer nunca. La IA lo lee en todas las conversaciones."}
          {pestana === "setting" && "Paso a paso para llevar la conversación a la llamada de conocimiento. Solo lo lee cuando el objetivo es call setting."}
          {pestana === "closing" && "Paso a paso para llevar la conversación a la llamada de venta (cualificación por chat). Solo lo lee cuando el objetivo es closing."}
          {pestana === "aprendido" && "Lo que has corregido en el simulador. Cada corrección solo le llega a las conversaciones de su objetivo."}
        </p>
        {pestana === "general" && (
          <Textarea
            value={instrucciones}
            onChange={(e) => setInstrucciones(e.target.value)}
            readOnly={!editable}
            rows={12}
            maxLength={datos.limite}
            placeholder="Ejemplo: Eres Laura, del equipo de... Hablas cercano..."
            className="min-h-[260px] font-mono text-[13px] leading-relaxed"
          />
        )}
        {pestana === "setting" && editable && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2 text-xs text-muted-foreground">
            <span className="flex-1">
              {instrSetting.trim()
                ? "La IA sigue estas instrucciones cuando el objetivo es call setting."
                : "Vacío: mientras no escribas nada, la IA usa la base de Settervia para call setting (ya funciona sin entrenar)."}
            </span>
            {!instrSetting.trim() && (
              <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => cambiarParte("setting", datos.bases.call_setting)}>
                Ver la base para retocarla
              </Button>
            )}
            <Button size="sm" className="cursor-pointer" disabled={generando !== null} onClick={() => void generar("call_setting")}>
              {generando === "call_setting" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} ✨ Crear desde mis documentos
            </Button>
          </div>
        )}
        {pestana === "setting" && (
          <Textarea
            value={instrSetting}
            onChange={(e) => setInstrSetting(e.target.value)}
            readOnly={!editable}
            rows={12}
            maxLength={datos.limite}
            placeholder="Cómo conectas, cuándo propones la llamada, tus frases para proponerla, cómo agendas..."
            className="min-h-[260px] font-mono text-[13px] leading-relaxed"
          />
        )}
        {pestana === "closing" && editable && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2 text-xs text-muted-foreground">
            <span className="flex-1">
              {instrClosing.trim()
                ? "La IA sigue estas instrucciones cuando el objetivo es closing."
                : "Vacío: mientras no escribas nada, la IA usa la base de Settervia para closing (ya funciona sin entrenar)."}
            </span>
            {!instrClosing.trim() && (
              <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => cambiarParte("closing", datos.bases.closing)}>
                Ver la base para retocarla
              </Button>
            )}
            <Button size="sm" className="cursor-pointer" disabled={generando !== null} onClick={() => void generar("closing")}>
              {generando === "closing" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} ✨ Crear desde mis documentos
            </Button>
          </div>
        )}
        {pestana === "closing" && (
          <Textarea
            value={instrClosing}
            onChange={(e) => setInstrClosing(e.target.value)}
            readOnly={!editable}
            rows={12}
            maxLength={datos.limite}
            placeholder="Cualificación por chat: situación, objetivo con cifra y plazo, obstáculo, importancia, si está dispuesta a invertir..."
            className="min-h-[260px] font-mono text-[13px] leading-relaxed"
          />
        )}
        {propuesta && ((propuesta.obj === "call_setting" && pestana === "setting") || (propuesta.obj === "closing" && pestana === "closing")) && (
          <div className="space-y-2 rounded-xl border-2 border-primary/50 p-3">
            <p className="text-sm font-medium">✨ Propuesta desde tus {propuesta.docs} documentos (todavía no está puesta)</p>
            <Textarea
              value={propuesta.texto}
              onChange={(e) => setPropuesta({ ...propuesta, texto: e.target.value })}
              rows={10}
              className="font-mono text-[12px] leading-relaxed"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="cursor-pointer"
                onClick={() => {
                  const actual = propuesta.obj === "closing" ? instrClosing : instrSetting;
                  const junto = actual.trim() ? `${propuesta.texto.trim()}\n\nLO QUE YA TENÍA (manda si algo choca)\n${actual.trim()}` : propuesta.texto;
                  cambiarParte(propuesta.obj === "closing" ? "closing" : "setting", junto);
                  setPropuesta(null);
                  toast.success("Fusionado: la propuesta y lo que ya tenías. Revísalo y pulsa Guardar.");
                }}
              >
                Fusionar
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="cursor-pointer"
                onClick={() => {
                  if (!confirm("¿Sustituir tus instrucciones actuales por la propuesta? Lo de antes se pierde si guardas.")) return;
                  cambiarParte(propuesta.obj === "closing" ? "closing" : "setting", propuesta.texto);
                  setPropuesta(null);
                  toast.success("Sustituido. Revísalo y pulsa Guardar.");
                }}
              >
                Sustituir lo que tengo
              </Button>
              <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => setPropuesta(null)}>
                Descartar
              </Button>
            </div>
          </div>
        )}
        {editable && pestana !== "aprendido" && (
          <div className="flex items-center justify-end gap-2">
            <span className="text-xs text-muted-foreground">
              {atras[pestana as Parte].length ? `Puedes volver atrás ${atras[pestana as Parte].length} ${atras[pestana as Parte].length === 1 ? "vez" : "veces"}` : ""}
            </span>
            <Button
              size="sm"
              variant="outline"
              className="cursor-pointer"
              disabled={!atras[pestana as Parte].length}
              onClick={() => volverAtras(pestana as Parte)}
            >
              ↶ Volver atrás
            </Button>
          </div>
        )}
        {editable && pestana !== "aprendido" && (
          <AjustarInstrucciones
            key={pestana}
            parte={pestana === "setting" ? "call_setting" : pestana === "closing" ? "closing" : "general"}
            texto={pestana === "setting" ? instrSetting : pestana === "closing" ? instrClosing : instrucciones}
            onNuevo={(t) => cambiarParte(pestana === "setting" ? "setting" : pestana === "closing" ? "closing" : "general", t)}
          />
        )}
        {pestana === "aprendido" && (
          <div className="space-y-4">
            {(["call_setting", "closing"] as const).map((o) => {
              const lista = (datos.correcciones ?? []).filter((c) => c.objetivo === o);
              return (
                <div key={o} className="space-y-2">
                  <p className="text-sm font-medium">{o === "closing" ? "Closing" : "Call setting"} · {lista.length}</p>
                  {lista.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Todavía no hay. Se guardan desde el simulador con «Guardar en el cerebro».</p>
                  ) : (
                    <div className="divide-y rounded-xl border">
                      {lista.map((c) => (
                        <div key={c.id} className="flex items-start gap-2 px-3 py-2 text-[13px]">
                          <p className="flex-1 whitespace-pre-line">{c.texto.replace(/^- /, "")}</p>
                          {editable && (
                            <Button size="sm" variant="ghost" className="cursor-pointer text-destructive" onClick={() => void borrarCorreccion(c.id)} aria-label="Borrar corrección">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {editable && pestana === "general" && (
          <AnalisisEstilo
            documentos={datos.documentos.filter((d) => d.uso === "estilo")}
            onCambioDocs={() => void cargar()}
            onUsarEstilo={(texto) => cambiarParte("general", instrucciones.trim() ? `${instrucciones.trim()}\n\n# COMO HABLO (analisis de mis conversaciones)\n${texto}` : texto)}
            onUsarPreguntas={(texto) => setNegocio((t) => (t.trim() ? `${t.trim()}\n\n${texto}` : texto))}
          />
        )}
      </section>

      {/* 2. Negocio */}
      <section className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary shrink-0">
            <Store className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <h2 className="font-semibold">2. Tu negocio</h2>
            <p className="text-sm text-muted-foreground">
              Qué vendes, precios, enlaces, horarios y las preguntas que más te hacen. La IA lo usa para responder
              con datos reales.
            </p>
          </div>
        </div>
        {editable && !negocio.trim() && (
          <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => setNegocio(PLANTILLA_NEGOCIO)}>
            Rellenar con una guia
          </Button>
        )}
        <Textarea
          value={negocio}
          onChange={(e) => setNegocio(e.target.value)}
          readOnly={!editable}
          rows={10}
          maxLength={datos.limite}
          placeholder="Que vendes, a quien, precios, enlace para agendar, preguntas frecuentes..."
          className="min-h-[220px] text-[13px] leading-relaxed"
        />
      </section>

      {/* 3. Documentos */}
      <section className="rounded-2xl border bg-card p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15 text-primary shrink-0">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-semibold">3. Documentos</h2>
            <p className="text-sm text-muted-foreground">
              Sube cada documento donde toca: los de call setting solo los lee cuando la conversación va a call setting, y los de
              closing solo cuando va a closing. Así no se mezclan. Solo se guarda el texto.
            </p>
          </div>
        </div>
        {(
          [
            ["call_setting", "Documentos de call setting", "Guiones, casos reales y ejemplos para llevar a la llamada de conocimiento."],
            ["closing", "Documentos de closing", "Guiones y ejemplos para cualificar y llevar a la llamada de venta."],
            [null, "Documentos para todo", "Información del negocio, tu historia, preguntas frecuentes... La IA los lee siempre."],
          ] as const
        ).map(([obj, titulo, nota]) => {
          const lista = docsNegocio.filter((d) => (d.objetivo ?? null) === obj);
          return (
            <div key={titulo} className="space-y-2 rounded-xl border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1">
                  <p className="text-sm font-medium">
                    {titulo} <span className="text-muted-foreground">({lista.length})</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{nota}</p>
                </div>
                {editable && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                    {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    Subir aquí
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.docx,.txt,.md,.csv,application/pdf,text/plain"
                      className="hidden"
                      onChange={(e) => {
                        void subir(e.target.files, obj);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
              {lista.length === 0 ? (
                <p className="text-xs text-muted-foreground">Todavía no hay documentos aquí.</p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {lista.map((d) => (
                    <div key={d.id} className={cn("flex items-center gap-3 px-3 py-2", !d.activo && "opacity-55")}>
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm truncate">{d.nombre}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {d.caracteres.toLocaleString("es")} caracteres · {d.activo ? "la IA lo usa" : "en pausa"}
                        </p>
                      </div>
                      {editable && (
                        <>
                          <select
                            value={d.objetivo ?? "todo"}
                            onChange={(e) => void objetivoDoc(d, e.target.value)}
                            className="rounded-md border bg-background px-2 py-1 text-xs"
                            aria-label={`Mover ${d.nombre}`}
                          >
                            <option value="call_setting">Call setting</option>
                            <option value="closing">Closing</option>
                            <option value="todo">Para todo</option>
                          </select>
                          <Button size="sm" variant="ghost" className="cursor-pointer" onClick={() => cambiarDoc(d, "activar")}>
                            {d.activo ? "Pausar" : "Usar"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="cursor-pointer text-destructive"
                            onClick={() => cambiarDoc(d, "borrar")}
                            aria-label={`Borrar ${d.nombre}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <p className="text-xs text-muted-foreground">PDF, Word (.docx), .txt, .md o .csv · hasta 8 MB cada uno.</p>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" nativeButton={false} render={<Link href="/simulador" />}>
          <FlaskConical className="h-4 w-4 mr-1.5" />
          Probar mi IA
        </Button>
        {datos.historial.length > 0 && (
          <Button variant="ghost" className="cursor-pointer" onClick={() => setVerHistorial((v) => !v)}>
            <History className="h-4 w-4 mr-1.5" />
            Versiones anteriores
          </Button>
        )}
      </div>

      {verHistorial && (
        <div className="rounded-xl border divide-y">
          {datos.historial.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>{new Date(h.fecha).toLocaleString("es")}</span>
              {editable && (
                <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => restaurar(h.id)}>
                  Volver a esta
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:left-64">
          <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5" />
              {cambios ? "Tienes cambios sin guardar" : "Todo guardado"}
            </p>
            <Button onClick={guardar} disabled={!cambios || guardando} className="cursor-pointer">
              {guardando ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
