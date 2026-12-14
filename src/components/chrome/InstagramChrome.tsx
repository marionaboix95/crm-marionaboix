"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Loader2, Pause, Pencil, Play, Search, Send, SkipForward, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/layout/PageHeader";

interface Envio {
  id: string;
  tipo: "seguimiento" | "apertura" | "reactivacion" | "retomar";
  flujo: string;
  paso: number;
  usuarioIg: string;
  nombre: string | null;
  texto: string;
  textoVisto: string | null;
  motivo: string | null;
  estado: string;
  error: string | null;
  createdAt: string;
  enviadoAt: string | null;
  updatedAt: string;
}

interface Datos {
  noSetear: string[];
  ajustes: { aprobar: boolean; pausadoHasta: string | null; motivoPausa: string | null; ultimaEjecucion: string | null };
  limiteAperturas: number;
  horaEspana: number;
  pendientes: Envio[];
  registro: Envio[];
}

const ETIQUETA: Record<string, string> = {
  se_calla: "Se calló",
  enlace: "Enlace sin agendar",
  apertura: "Nuevo seguidor",
  reactivacion: "Reactivación 60 días",
  retomar: "Retomar conversación",
};

const fecha = (s: string | null) =>
  s ? new Date(s).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

/**
 * Lo que la tarea envía desde el Chrome de Mariona fuera de las 24 h de Meta. Solo la
 * cuenta original lo ve.
 */
export function InstagramChrome() {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pestana, setPestana] = useState("hoy");
  const [buscando, setBuscando] = useState(false);

  async function buscarRetomar() {
    setBuscando(true);
    try {
      const r = await fetch("/api/chrome/retomar", { method: "POST" });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(body.error ?? "No se pudo buscar");
      toast.success(
        body.propuestos
          ? `${body.propuestos} conversaciones para retomar (revísalas abajo)`
          : body.revisados
            ? "Las que quedan sin contestar no parecen posibles clientes"
            : "No hay conversaciones sin contestar"
      );
      void cargar();
    } finally {
      setBuscando(false);
    }
  }

  const cargar = useCallback(async () => {
    const r = await fetch("/api/chrome", { cache: "no-store" });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return setError(body.error ?? "No se pudo cargar");
    setError(null);
    setD(body);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const seguimientos = useMemo(() => (d?.pendientes ?? []).filter((e) => !(e.tipo === "apertura" && e.paso === 1)), [d]);
  const aperturas = useMemo(() => (d?.pendientes ?? []).filter((e) => e.tipo === "apertura" && e.paso === 1), [d]);

  async function accion(id: string, accion: string, extra: Record<string, unknown> = {}): Promise<void> {
    const r = await fetch(`/api/chrome/envios/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion, ...extra }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      toast.error(body.error ?? "No se pudo guardar");
      return;
    }
    void cargar();
  }

  async function aprobarTodo(tipo: "seguimientos" | "apertura") {
    const r = await fetch("/api/chrome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "aprobar_todo", tipo }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo aprobar");
    toast.success(`${body.aprobados} aprobados`);
    void cargar();
  }

  async function ajustes(cambio: Record<string, unknown>) {
    const r = await fetch("/api/chrome/ajustes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cambio) });
    if (!r.ok) return toast.error("No se pudo guardar");
    void cargar();
  }

  if (error) return <p className="p-6 text-sm text-destructive">{error}</p>;
  if (!d) return <p className="p-6 text-sm text-muted-foreground">Cargando…</p>;

  const pausado = d.ajustes.pausadoHasta && new Date(d.ajustes.pausadoHasta) > new Date();
  const enviadosHoy = d.registro.filter((e) => e.estado === "enviado" && e.enviadoAt && new Date(e.enviadoAt).toDateString() === new Date().toDateString());

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Instagram desde Chrome"
        subtitle="Lo que se envía desde tu Chrome cuando ya han pasado las 24 h: seguimientos, reactivación a los 60 días y aperturas a nuevos seguidores. Solo lo ves tú."
        stats={[
          { label: "Por enviar", value: seguimientos.length },
          { label: "Nuevos seguidores", value: aperturas.length },
          { label: "Enviados hoy", value: enviadosHoy.length },
          { label: "Aperturas al día", value: d.limiteAperturas },
        ]}
        tabs={[
          { value: "hoy", label: "Para enviar hoy", count: seguimientos.length },
          { value: "seguidores", label: "Nuevos seguidores", count: aperturas.length },
          { value: "registro", label: "Registro y amigos" },
        ]}
        activeTab={pestana}
        onTabChange={setPestana}
      />

      <div className="space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={d.ajustes.aprobar} onChange={(e) => void ajustes({ aprobar: e.target.checked })} />
            Aprobar la lista antes de enviar
          </label>
          <span className="text-muted-foreground">·</span>
          {pausado ? (
            <>
              <Badge variant="destructive">En pausa hasta {fecha(d.ajustes.pausadoHasta)}</Badge>
              {d.ajustes.motivoPausa && <span className="text-muted-foreground">{d.ajustes.motivoPausa}</span>}
              <Button size="sm" variant="outline" onClick={() => void ajustes({ reanudar: true })}>
                <Play className="mr-1 h-3.5 w-3.5" /> Reanudar
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => void ajustes({ pausarHoras: 48, motivo: "Pausado a mano" })}>
              <Pause className="mr-1 h-3.5 w-3.5" /> Pausar 48 h
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground">
            Se envía de 9:00 a 22:00 (España), de 2 a 5 min entre mensajes.
            {d.ajustes.ultimaEjecucion ? ` Última vez: ${fecha(d.ajustes.ultimaEjecucion)}.` : " La tarea aún no ha pasado."}
          </span>
        </div>

        {pestana === "hoy" && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed bg-card p-3 text-sm">
            <p className="flex-1 text-muted-foreground">
              ¿Tienes mensajes sin contestar de hace días? La IA mira cuáles son posibles clientes y te escribe cómo retomarlos («ostras perdona, se me quedó tu mensaje abajo…»). Cuando contesten, sigue la IA.
            </p>
            <Button size="sm" variant="outline" onClick={() => void buscarRetomar()} disabled={buscando}>
              {buscando ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1 h-3.5 w-3.5" />}
              Buscar conversaciones sin contestar
            </Button>
          </div>
        )}
        {pestana === "hoy" && (
          <Lista
            vacio="Hoy no hay nadie a quien escribir. Aparecen aquí a partir del día 3 sin contestar."
            items={seguimientos}
            onAccion={accion}
            onAprobarTodo={() => void aprobarTodo("seguimientos")}
          />
        )}
        {pestana === "seguidores" && (
          <Lista
            vacio="Aún no hay nuevos seguidores. La tarea de Chrome los mira en Instagram y los trae aquí."
            items={aperturas}
            onAccion={accion}
            onAprobarTodo={() => void aprobarTodo("apertura")}
            nota={`Se envían como mucho ${d.limiteAperturas} aperturas al día y 8 por tanda.`}
          />
        )}
        {pestana === "registro" && <NoSetear inicial={d.noSetear} onGuardar={(l) => void ajustes({ noSetear: l })} />}
        {pestana === "registro" && (
          <div className="divide-y rounded-lg border bg-card">
            {d.registro.length === 0 && <p className="p-4 text-sm text-muted-foreground">Todavía no se ha enviado nada.</p>}
            {d.registro.map((e) => (
              <div key={e.id} className="flex flex-col gap-1 p-3 text-sm md:flex-row md:items-start md:gap-4">
                <div className="w-44 shrink-0">
                  <a href={`https://instagram.com/${e.usuarioIg}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    @{e.usuarioIg}
                  </a>
                  <div className="text-xs text-muted-foreground">{fecha(e.enviadoAt ?? e.updatedAt)}</div>
                </div>
                <div className="flex-1 whitespace-pre-line text-muted-foreground">{e.texto}</div>
                <Badge variant={e.estado === "enviado" ? "default" : "secondary"}>
                  {e.estado === "enviado" ? "Enviado" : e.estado === "saltado" ? "Saltado" : "Cancelado"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function NoSetear({ inicial, onGuardar }: { inicial: string[]; onGuardar: (l: string[]) => void }) {
  const [texto, setTexto] = useState(inicial.join("\n"));
  return (
    <div className="space-y-2 rounded-lg border bg-card p-3 text-sm">
      <p className="font-medium">No escribir nunca a</p>
      <p className="text-xs text-muted-foreground">
        Amigos, familia y equipo. Ni la IA ni Chrome les escriben. Un nombre (como sale en Instagram) o un @usuario por línea.
      </p>
      <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={6} />
      <Button size="sm" onClick={() => { onGuardar(texto.split("\n")); toast.success("Lista guardada"); }}>
        Guardar lista
      </Button>
    </div>
  );
}

function Lista({
  items,
  vacio,
  nota,
  onAccion,
  onAprobarTodo,
}: {
  items: Envio[];
  vacio: string;
  nota?: string;
  onAccion: (id: string, accion: string, extra?: Record<string, unknown>) => Promise<void>;
  onAprobarTodo: () => void;
}) {
  const propuestos = items.filter((e) => e.estado === "propuesto").length;
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{vacio}</p>;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
        {propuestos > 0 && (
          <Button size="sm" className="ml-auto" onClick={onAprobarTodo}>
            <Check className="mr-1 h-3.5 w-3.5" /> Aprobar todos ({propuestos})
          </Button>
        )}
      </div>
      {items.map((e) => (
        <Tarjeta key={e.id} e={e} onAccion={onAccion} />
      ))}
    </div>
  );
}

function Tarjeta({ e, onAccion }: { e: Envio; onAccion: (id: string, accion: string, extra?: Record<string, unknown>) => Promise<void> }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(e.texto);
  const [visto, setVisto] = useState(e.textoVisto ?? "");
  return (
    <div className="rounded-lg border bg-card p-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <a href={`https://instagram.com/${e.usuarioIg}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
          @{e.usuarioIg}
        </a>
        {e.nombre && <span className="text-muted-foreground">{e.nombre}</span>}
        <Badge variant="outline">{ETIQUETA[e.flujo] ?? e.flujo}</Badge>
        {e.estado === "aprobado" && <Badge>Aprobado</Badge>}
        {e.estado === "error" && <Badge variant="destructive">Error: {e.error}</Badge>}
      </div>
      {e.motivo && <p className="mb-2 text-xs text-muted-foreground">{e.motivo}</p>}
      {editando ? (
        <div className="space-y-2">
          <Textarea value={texto} onChange={(v) => setTexto(v.target.value)} rows={3} />
          {e.textoVisto !== null && (
            <>
              <p className="text-xs text-muted-foreground">Si ha visto el mensaje anterior:</p>
              <Textarea value={visto} onChange={(v) => setVisto(v.target.value)} rows={3} />
            </>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={async () => {
                await onAccion(e.id, "texto", { texto, textoVisto: e.textoVisto !== null ? visto : undefined });
                setEditando(false);
              }}
            >
              Guardar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="whitespace-pre-line rounded-md bg-muted/50 p-2">{e.texto}</p>
          {e.textoVisto && (
            <p className="mt-1 whitespace-pre-line rounded-md bg-muted/30 p-2 text-muted-foreground">
              <span className="text-xs font-medium">Si lo ha visto: </span>
              {e.textoVisto}
            </p>
          )}
        </>
      )}
      {!editando && (
        <div className="mt-2 flex flex-wrap gap-2">
          {e.estado !== "aprobado" && (
            <Button size="sm" onClick={() => void onAccion(e.id, "aprobar")}>
              <Check className="mr-1 h-3.5 w-3.5" /> Aprobar
            </Button>
          )}
          {e.estado === "aprobado" && (
            <Button size="sm" variant="outline" onClick={() => void onAccion(e.id, "proponer")}>
              <Undo2 className="mr-1 h-3.5 w-3.5" /> Quitar aprobación
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setEditando(true)}>
            <Pencil className="mr-1 h-3.5 w-3.5" /> Cambiar texto
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(e.texto).then(() => toast.success("Copiado"));
            }}
          >
            <Copy className="mr-1 h-3.5 w-3.5" /> Copiar
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (confirm(`¿Ya le has enviado tú este mensaje a @${e.usuarioIg}?`)) void onAccion(e.id, "enviado", { textoEnviado: e.texto });
            }}
          >
            <Send className="mr-1 h-3.5 w-3.5" /> Ya lo he enviado yo
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void onAccion(e.id, "saltar")}>
            <SkipForward className="mr-1 h-3.5 w-3.5" /> No enviar
          </Button>
        </div>
      )}
    </div>
  );
}
