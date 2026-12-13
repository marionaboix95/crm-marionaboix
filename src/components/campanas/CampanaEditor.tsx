"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { DATOS_POSIBLES, ETIQUETA_DATO } from "@/lib/lead-magnet-reglas";
import type { CampanaUI, DatosCampanas } from "@/components/campanas/tipos";

const campo = "block space-y-1 text-sm";
const ayuda = "text-xs text-muted-foreground";
const selectCls = "h-9 w-full rounded-lg border bg-background px-2 text-sm";

function Opcion({ activa, onClick, titulo, texto, disabled }: { activa: boolean; onClick: () => void; titulo: string; texto: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activa}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "rounded-lg border p-3 text-left text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
        activa ? "border-primary ring-1 ring-primary" : "hover:bg-muted/50"
      )}
    >
      <span className="block font-medium">{titulo}</span>
      <span className={ayuda}>{texto}</span>
    </button>
  );
}

/** Crear o editar una campana de palabra clave con lead magnet. */
export function CampanaEditor({
  campana,
  datos,
  onCerrar,
  onGuardada,
}: {
  campana: CampanaUI | null;
  datos: DatosCampanas;
  onCerrar: () => void;
  onGuardada: () => void;
}) {
  const [f, setF] = useState({
    nombre: campana?.nombre ?? "",
    palabras: campana?.palabras.toUpperCase() ?? "",
    descripcion: campana?.descripcion ?? "",
    recursoTipo: campana?.recursoTipo ?? (datos.subidaActiva ? "archivo" : "enlace"),
    recursoUrl: campana?.recursoUrl ?? "",
    archivoKey: campana?.archivoKey ?? "",
    archivoNombre: campana?.archivoNombre ?? "",
    archivoMime: campana?.archivoMime ?? "",
    pedirDatos: campana?.pedirDatos ?? [],
    preguntaExtra: campana?.preguntaExtra ?? "",
    mensaje: campana?.mensaje ?? "",
    despues: campana?.despues ?? "setting",
    etapaId: campana?.etapaId ?? "",
    activa: campana?.activa ?? true,
  });
  const [subiendo, setSubiendo] = useState(false);
  const [proponiendo, setProponiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const pide = f.pedirDatos.length > 0 || Boolean(f.preguntaExtra.trim());

  async function subir(archivo: File) {
    setSubiendo(true);
    try {
      const r = await fetch("/api/campanas/archivo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: archivo.name, mime: archivo.type, size: archivo.size }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error ?? "No se pudo subir");
      const put = await fetch(b.uploadUrl, { method: "PUT", headers: { "Content-Type": archivo.type }, body: archivo });
      if (!put.ok) throw new Error("No se pudo subir el archivo");
      setF((x) => ({ ...x, archivoKey: b.key, archivoNombre: archivo.name, archivoMime: archivo.type }));
      toast.success("Documento subido");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo subir");
    } finally {
      setSubiendo(false);
    }
  }

  async function proponer() {
    setProponiendo(true);
    const r = await fetch("/api/campanas/proponer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre: f.nombre, descripcion: f.descripcion, pedirDatos: f.pedirDatos, preguntaExtra: f.preguntaExtra }),
    });
    const b = await r.json().catch(() => ({}));
    setProponiendo(false);
    if (!r.ok || !b.mensaje) return toast.error("No se pudo proponer ahora");
    set("mensaje", b.mensaje);
  }

  async function guardar() {
    setGuardando(true);
    const cuerpo = { ...f, palabras: f.palabras, etapaId: f.etapaId || null };
    const r = await fetch(campana ? `/api/campanas/${campana.id}` : "/api/campanas", {
      method: campana ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    const b = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) return toast.error(b.error ?? "No se pudo guardar");
    toast.success(campana ? "Campaña guardada" : "Campaña creada");
    onGuardada();
  }

  async function borrar() {
    if (!campana || !window.confirm(`¿Borrar la campaña «${campana.nombre}»? Las personas que ya llegaron se quedan en tus contactos.`)) return;
    const r = await fetch(`/api/campanas/${campana.id}`, { method: "DELETE" });
    if (!r.ok) return toast.error("No se pudo borrar");
    toast.success("Campaña borrada");
    onGuardada();
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onCerrar()}>
      <DialogContent className="sm:max-w-2xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{campana ? "Editar campaña" : "Nueva campaña de palabra clave"}</DialogTitle>
          <DialogDescription>Para regalar un documento (guía, checklist, plantilla...) a quien comente tu palabra.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={campo}>
              <span className="font-medium">Nombre del documento</span>
              <Input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} maxLength={80} placeholder="Ej.: la guía de los 5 errores" />
            </label>
            <label className={campo}>
              <span className="font-medium">Palabra clave</span>
              <Input value={f.palabras} onChange={(e) => set("palabras", e.target.value.toUpperCase())} maxLength={300} placeholder="Ej.: GUÍA" />
              <span className={ayuda}>Varias separadas por comas. Usa una distinta en cada campaña.</span>
            </label>
          </div>

          <label className={campo}>
            <span className="font-medium">De qué va y para quién es</span>
            <Textarea value={f.descripcion} onChange={(e) => set("descripcion", e.target.value)} rows={2} maxLength={600} placeholder="Ej.: los 5 errores que hacen que no vendas por Instagram, para coaches que empiezan." />
            <span className={ayuda}>Con esto la IA sabe de qué hablar después de entregarlo.</span>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">El documento</legend>
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
              <Opcion activa={f.recursoTipo === "archivo"} onClick={() => set("recursoTipo", "archivo")} titulo="Subir archivo" disabled={!datos.subidaActiva && f.recursoTipo !== "archivo"} texto={datos.subidaActiva ? `PDF o imagen, hasta ${datos.maximoMb} MB` : "No disponible todavía"} />
              <Opcion activa={f.recursoTipo === "enlace"} onClick={() => set("recursoTipo", "enlace")} titulo="Pegar enlace" texto="Drive, Canva, Notion, tu web..." />
            </div>
            {f.recursoTipo === "archivo" ? (
              datos.subidaActiva ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed p-3 text-sm hover:bg-muted/40">
                  {subiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  <span className="truncate">{f.archivoNombre || "Elegir archivo"}</span>
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={subiendo} onChange={(e) => e.target.files?.[0] && subir(e.target.files[0])} />
                </label>
              ) : (
                <p className={ayuda}>La subida de archivos aún no está activa en tu cuenta: de momento, pega un enlace.</p>
              )
            ) : (
              <Input value={f.recursoUrl} onChange={(e) => set("recursoUrl", e.target.value.trim())} placeholder="https://..." inputMode="url" />
            )}
            {f.recursoTipo === "enlace" && <p className={ayuda}>Comprueba que el enlace se abre sin pedir permiso (en Drive: «Cualquier persona con el enlace»).</p>}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Antes de entregarlo, pedir</legend>
            <div className="flex flex-wrap gap-2">
              {DATOS_POSIBLES.map((dato) => {
                const on = f.pedirDatos.includes(dato);
                return (
                  <button
                    key={dato}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => set("pedirDatos", on ? f.pedirDatos.filter((x) => x !== dato) : [...f.pedirDatos, dato])}
                    className={cn("rounded-lg border px-3 py-1.5 text-sm cursor-pointer", on ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted/50")}
                  >
                    {ETIQUETA_DATO[dato]}
                  </button>
                );
              })}
            </div>
            <Input value={f.preguntaExtra} onChange={(e) => set("preguntaExtra", e.target.value)} maxLength={200} placeholder="Pregunta propia (opcional): ¿a qué te dedicas?" />
            <p className={ayuda}>
              {pide ? "La IA lo pide de uno en uno, lo guarda en la ficha del contacto y después manda el documento." : "Sin datos: el documento va en el primer mensaje."}
            </p>
          </fieldset>

          <label className={campo}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-medium">Primer mensaje privado</span>
              <Button type="button" size="sm" variant="ghost" onClick={proponer} disabled={proponiendo || !f.nombre.trim()} className="cursor-pointer">
                {proponiendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Proponer con IA
              </Button>
            </span>
            <Textarea value={f.mensaje} onChange={(e) => set("mensaje", e.target.value)} rows={4} maxLength={900} placeholder={pide ? "Holaa{nombre}! Te la paso ahora mismo 😊 A qué email te la envío?" : "Holaa{nombre}! Aquí tienes la guía 👉 {enlace}\n\nY ahora mismo ya vendes algo por Instagram o estás empezando?"} />
            <span className={ayuda}>
              {"{nombre}"} pone su nombre{pide ? "" : " y {enlace} el enlace al documento"}. Tiene que acabar con una pregunta que tenga sentido para tu negocio: si no contestan, Meta no deja seguir la conversación.
            </span>
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Después de entregarlo, la IA...</legend>
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
              <Opcion activa={f.despues === "setting"} onClick={() => set("despues", "setting")} titulo="Sigue hablando para agendar" texto="Recomendado: conecta con lo que le interesa y, cuando toque, propone la llamada." />
              <Opcion activa={f.despues === "solo_entregar"} onClick={() => set("despues", "solo_entregar")} titulo="Solo lo entrega" texto="Contesta si le preguntan, pero no propone llamadas." />
            </div>
          </fieldset>

          {datos.etapas.length > 0 && (
            <label className={campo}>
              <span className="font-medium">Etapa del pipeline para quien llega por aquí (opcional)</span>
              <select className={selectCls} value={f.etapaId} onChange={(e) => set("etapaId", e.target.value)}>
                <option value="">No mover</option>
                {datos.etapas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            {campana ? (
              <Button type="button" variant="ghost" className="text-destructive cursor-pointer" onClick={borrar}>
                <Trash2 className="h-4 w-4" /> Borrar
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onCerrar} className="cursor-pointer">
                Cancelar
              </Button>
              <Button type="button" onClick={guardar} disabled={guardando || subiendo} className="cursor-pointer">
                {guardando && <Loader2 className="h-4 w-4 animate-spin" />} {campana ? "Guardar" : "Crear campaña"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
