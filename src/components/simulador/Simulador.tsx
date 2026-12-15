"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Brain, ExternalLink, FlaskConical, Loader2, MessageSquareText, Send, Sparkles, User, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/PageHeader";
import { CamposPersonalizadosLista } from "@/components/contacts/CamposPersonalizados";
import { CHANNELS, CHANNEL_LABELS, type Channel } from "@/lib/channels/types";
import { CHANNEL_COLORS, ChannelIcon } from "@/components/icons/channels";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface Mensaje {
  id: string;
  direction: "in" | "out";
  body: string | null;
  createdAt: string | Date;
}

interface ResultadoAgente {
  ok: boolean;
  reason?: string;
  reply?: string;
  toolCalls?: number;
}

interface EstadoCrm {
  name: string;
  tags: string[];
  customFields: Record<string, unknown> | null;
  aiSummary: string | null;
  deals: Array<{ id: string; stageId: string; title: string }>;
  activities: Array<{ id: string; description: string; type: string }>;
}

interface Etapa {
  id: string;
  name: string;
  color: string;
}

/**
 * Chat de prueba contra el agente real, sin ningun canal conectado. El operador
 * escribe como cliente; la respuesta vuelve en la misma llamada. Al lado se ve lo que
 * el agente fue cambiando en el CRM (etapa, campos, resumen, actividades).
 */
export function Simulador() {
  const [canal, setCanal] = useState<Channel>("instagram");
  const [palabra, setPalabra] = useState("");
  const [objetivo, setObjetivo] = useState<"call_setting" | "closing">("call_setting");
  const [objetivoConv, setObjetivoConv] = useState<"call_setting" | "closing" | null>(null);
  const [correcciones, setCorrecciones] = useState(0);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [ultimo, setUltimo] = useState<ResultadoAgente | null>(null);
  const [estado, setEstado] = useState<EstadoCrm | null>(null);
  const [etapas, setEtapas] = useState<Etapa[]>([]);
  const finRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/pipeline")
      .then((r) => r.json())
      .then((data: Etapa[]) => setEtapas(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajes.length, ocupado]);

  const cargarEstado = async (id: string) => {
    try {
      const res = await fetch(`/api/contacts/${id}`, { cache: "no-store" });
      if (res.ok) setEstado((await res.json()) as EstadoCrm);
    } catch {
      /* el panel es informativo */
    }
  };

  const nuevaConversacion = async (modo: "palabra" | "seguidor") => {
    if (modo === "palabra" && !palabra.trim()) {
      toast.error("Escribe la palabra clave que comenta o escribe el seguidor");
      return;
    }
    setCreando(true);
    try {
      const res = await fetch("/api/simulador/conversaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ canal, modo, objetivo, palabra: modo === "palabra" ? palabra.trim() : undefined }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? "No se pudo crear");
      const data = (await res.json()) as { conversationId: string; contactId: string; messages?: Mensaje[] };
      setConversationId(data.conversationId);
      setContactId(data.contactId);
      setMensajes(data.messages ?? []);
      setCorrecciones(0);
      setObjetivoConv(objetivo);
      setTexto(modo === "palabra" ? palabra.trim() : "");
      setUltimo(null);
      setEstado(null);
      void cargarEstado(data.contactId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setCreando(false);
    }
  };

  const enviar = async () => {
    const t = texto.trim();
    if (!t || !conversationId || ocupado) return;
    setTexto("");
    setOcupado(true);
    setMensajes((prev) => [...prev, { id: `tmp-${Date.now()}`, direction: "in", body: t, createdAt: new Date() }]);
    try {
      const res = await fetch("/api/simulador/mensajes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, texto: t }),
      });
      const data = (await res.json()) as { agente?: ResultadoAgente; messages?: Mensaje[]; mensaje?: string; error?: string; estado?: unknown };
      if (!res.ok) throw new Error(data.mensaje ?? data.error ?? "Error");
      setMensajes(data.messages ?? []);
      setUltimo(data.agente ?? null);
      if (data.agente && !data.agente.ok) {
        toast.message(`El agente no respondio: ${data.agente.reason ?? "sin motivo"}`);
      }
      if (contactId) void cargarEstado(contactId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setOcupado(false);
    }
  };

  const guardarEnCerebro = async () => {
    if (!conversationId) return;
    const res = await fetch("/api/simulador/aprender", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion: "guardar", conversationId }),
    });
    const data = (await res.json().catch(() => ({}))) as { guardadas?: number; error?: string };
    if (!res.ok) return toast.error(data.error ?? "No se pudo guardar");
    const donde = (data as { objetivo?: string }).objetivo === "closing" ? "closing" : "call setting";
    toast.success(data.guardadas ? `${data.guardadas} ${data.guardadas === 1 ? "corrección guardada" : "correcciones guardadas"} en el cerebro (entrenamiento de ${donde})` : "Ya estaba todo guardado");
    setCorrecciones(0);
  };

  const etapaActual = (() => {
    const deal = estado?.deals?.[0];
    if (!deal) return null;
    return etapas.find((e) => e.id === deal.stageId) ?? null;
  })();

  return (
    <div>
      <PageHeader
        title="Simulador"
        subtitle="Habla con el agente como si fueras un cliente. Nada sale a un canal real."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 flex flex-col min-h-[560px]">
          <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
            <CardTitle className="text-base flex items-center gap-2">
              <FlaskConical className="h-4 w-4" />
              Conversación simulada
            </CardTitle>
            <div className="flex items-center gap-2">
              <div className="flex gap-1">
                {CHANNELS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCanal(c)}
                    aria-pressed={canal === c}
                    title={CHANNEL_LABELS[c]}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full border transition-colors cursor-pointer",
                      canal === c ? "border-primary bg-primary/10" : "border-border bg-muted/40",
                      CHANNEL_COLORS[c]
                    )}
                  >
                    <ChannelIcon channel={c} className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <div className="mx-6 -mt-2 mb-1 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2.5">
            <span className="text-xs font-medium text-muted-foreground">Objetivo:</span>
            <div className="inline-flex rounded-md border bg-background p-0.5">
              {(["call_setting", "closing"] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setObjetivo(o)}
                  className={cn(
                    "cursor-pointer rounded px-3 py-1 text-xs font-medium",
                    objetivo === o ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {o === "call_setting" ? "Call setting" : "Closing"}
                </button>
              ))}
            </div>
            <span className="basis-full" />
            <span className="text-xs font-medium text-muted-foreground">Empezar como:</span>
            <Input
              value={palabra}
              onChange={(e) => setPalabra(e.target.value)}
              placeholder="Palabra clave (ej. LIBERTAD)"
              className="h-8 w-48"
            />
            <Button size="sm" variant="outline" onClick={() => void nuevaConversacion("palabra")} disabled={creando} className="cursor-pointer">
              {creando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquareText className="h-3.5 w-3.5" />}
              Comenta la palabra (escribe el seguidor)
            </Button>
            <Button size="sm" onClick={() => void nuevaConversacion("seguidor")} disabled={creando} className="cursor-pointer">
              {creando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
              Nuevo seguidor (escribimos nosotros)
            </Button>
          </div>

          <CardContent className="flex-1 flex flex-col gap-3">
            <div className="flex-1 overflow-y-auto rounded-lg border bg-muted/20 p-3 space-y-2 min-h-[380px] max-h-[60vh]">
              {!conversationId ? (
                <p className="text-sm text-muted-foreground text-center py-16">
                  Elige cómo empieza: el seguidor comenta o escribe una palabra clave, o es un nuevo seguidor y le escribimos nosotros.
                </p>
              ) : mensajes.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-16">
                  Escribi el primer mensaje como si fueras el cliente.
                </p>
              ) : (
                mensajes.map((m) =>
                  m.direction === "out" && conversationId ? (
                    <MensajeIa
                      key={m.id}
                      m={m}
                      conversationId={conversationId}
                      onGuardado={(texto) => {
                        setMensajes((prev) => prev.map((x) => (x.id === m.id ? { ...x, body: texto } : x)));
                        setCorrecciones((n) => n + 1);
                      }}
                    />
                  ) : (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm whitespace-pre-line text-primary-foreground shadow-xs">
                        <span className="mr-1.5 inline-flex align-middle opacity-70">
                          <User className="h-3 w-3" />
                        </span>
                        {m.body}
                      </div>
                    </div>
                  )
                )
              )}
              {ocupado && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2 text-sm text-muted-foreground flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    El agente esta pensando...
                  </div>
                </div>
              )}
              <div ref={finRef} />
            </div>

            <div className="flex gap-2">
              <Input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void enviar();
                  }
                }}
                placeholder={conversationId ? "Escribi como el cliente..." : "Primero crea una conversación"}
                disabled={!conversationId || ocupado}
              />
              <Button onClick={enviar} disabled={!conversationId || ocupado || !texto.trim()} className="cursor-pointer">
                <Send className="h-4 w-4" />
                Enviar
              </Button>
            </div>

            {conversationId && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2 text-xs text-muted-foreground">
                <span className="flex-1">
                  {objetivoConv && (
                    <b className="mr-1 text-foreground">Entrenando: {objetivoConv === "closing" ? "closing" : "call setting"}.</b>
                  )}
                  Pasa el ratón por un mensaje de la IA para editarlo o mejorarlo. La conversación sigue desde tu versión y, al guardar, el cerebro aprende.
                </span>
                <Button size="sm" disabled={!correcciones} onClick={() => void guardarEnCerebro()} className="cursor-pointer">
                  <Brain className="h-3.5 w-3.5" /> Guardar en el cerebro{correcciones ? ` (${correcciones})` : ""}
                </Button>
              </div>
            )}

            {ultimo && (
              <p className="text-[11px] text-muted-foreground">
                Ultimo turno: {ultimo.ok ? "respondio" : `no respondio (${ultimo.reason ?? "?"})`}
                {typeof ultimo.toolCalls === "number" && ` · ${ultimo.toolCalls} herramienta${ultimo.toolCalls === 1 ? "" : "s"}`}
                {conversationId && (
                  <>
                    {" · "}
                    <Link href={`/conversations/${conversationId}`} className="text-primary hover:underline inline-flex items-center gap-0.5">
                      ver en la bandeja <ExternalLink className="h-3 w-3" />
                    </Link>
                  </>
                )}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lo que ve el CRM</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {!estado ? (
              <p className="text-muted-foreground">
                Cuando el agente actúe sobre la ficha, lo vas a ver aquí: etapa, campos, resumen y actividades.
              </p>
            ) : (
              <>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Contacto</p>
                  <p className="font-medium">{estado.name}</p>
                  {estado.tags?.length > 0 && (
                    <p className="text-xs text-muted-foreground mt-0.5">{estado.tags.join(" · ")}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Etapa</p>
                  {etapaActual ? (
                    <span className="inline-flex items-center gap-1.5 mt-1 rounded-full border px-2 py-0.5 text-xs font-medium">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: etapaActual.color }} />
                      {etapaActual.name}
                    </span>
                  ) : (
                    <p className="text-muted-foreground">Sin operación todavía</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Datos</p>
                  <CamposPersonalizadosLista valores={estado.customFields} compacto mostrarVacios />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Resumen del agente</p>
                  <p className={cn("mt-0.5 whitespace-pre-line", !estado.aiSummary && "text-muted-foreground")}>
                    {estado.aiSummary ?? "Todavía no hay resumen."}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">
                    Actividades ({estado.activities?.length ?? 0})
                  </p>
                  <ul className="mt-1 space-y-1">
                    {(estado.activities ?? []).slice(-5).reverse().map((a) => (
                      <li key={a.id} className="text-xs text-muted-foreground truncate">
                        {a.description}
                      </li>
                    ))}
                  </ul>
                </div>
                {contactId && (
                  <Link href={`/contacts/${contactId}`} className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                    Abrir la ficha <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** Mensaje de la IA con «Editar» y «Mejorar»: la version buena sustituye a la original. */
function MensajeIa({ m, conversationId, onGuardado }: { m: Mensaje; conversationId: string; onGuardado: (texto: string) => void }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(m.body ?? "");
  const [porque, setPorque] = useState("");
  const [indicacion, setIndicacion] = useState("");
  const [pidiendo, setPidiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const llamar = async (cuerpo: Record<string, unknown>) => {
    const res = await fetch("/api/simulador/aprender", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId, messageId: m.id, ...cuerpo }),
    });
    const data = (await res.json().catch(() => ({}))) as { texto?: string; error?: string };
    if (!res.ok) throw new Error(data.error ?? "Error");
    return data;
  };

  const mejorar = async () => {
    setOcupado(true);
    try {
      const d = await llamar({ accion: "mejorar", indicacion });
      setTexto(d.texto ?? texto);
      if (indicacion.trim() && !porque) setPorque(indicacion.trim());
      setPidiendo(false);
      setEditando(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setOcupado(false);
    }
  };

  const guardar = async () => {
    if (!texto.trim()) return;
    setOcupado(true);
    try {
      await llamar({ accion: "corregir", texto, porque });
      onGuardado(texto.trim());
      setEditando(false);
      toast.success("Guardado. Pulsa «Guardar en el cerebro» al acabar.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="group flex flex-col items-start gap-1">
      {editando ? (
        <div className="w-full max-w-[85%] space-y-2 rounded-2xl border bg-card p-2.5 shadow-xs">
          <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} />
          <Input value={porque} onChange={(e) => setPorque(e.target.value)} placeholder="¿Por qué es mejor así? (opcional, ayuda a la IA a aprender)" className="h-8 text-xs" />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void guardar()} disabled={ocupado} className="cursor-pointer">
              {ocupado && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Guardar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditando(false)} className="cursor-pointer">
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="max-w-[80%] rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2 text-sm whitespace-pre-line shadow-xs">
          <span className="mr-1.5 inline-flex align-middle opacity-70">
            <Bot className="h-3 w-3" />
          </span>
          {m.body}
        </div>
      )}
      {!editando && (
        <div className="flex flex-wrap items-center gap-1.5 pl-1 text-xs opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
          <button type="button" className="text-muted-foreground hover:text-foreground cursor-pointer" onClick={() => { setTexto(m.body ?? ""); setEditando(true); }}>
            ✏️ Editar mensaje
          </button>
          <span className="text-muted-foreground">·</span>
          {pidiendo ? (
            <span className="flex items-center gap-1.5">
              <Input
                value={indicacion}
                onChange={(e) => setIndicacion(e.target.value)}
                placeholder="¿Qué cambiarías? (ej. más corto, pregunta de dónde es)"
                className="h-7 w-72 text-xs"
                onKeyDown={(e) => e.key === "Enter" && void mejorar()}
              />
              <Button size="sm" variant="outline" className="h-7 cursor-pointer" onClick={() => void mejorar()} disabled={ocupado}>
                {ocupado ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Mejorar
              </Button>
            </span>
          ) : (
            <button type="button" className="text-muted-foreground hover:text-foreground cursor-pointer" onClick={() => setPidiendo(true)}>
              ✨ Mejorar mensaje
            </button>
          )}
        </div>
      )}
    </div>
  );
}
