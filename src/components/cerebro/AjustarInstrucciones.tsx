"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Mic, Square, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/**
 * «Añadir o cambiar algo»: escribes o dictas lo que quieres y la IA lo mete en las
 * instrucciones sin tocar lo demás. Queda en el cuadro para revisarlo y Guardar.
 */
export function AjustarInstrucciones({
  texto,
  parte,
  onNuevo,
}: {
  texto: string;
  parte: "general" | "call_setting" | "closing";
  onNuevo: (texto: string) => void;
}) {
  const [indicacion, setIndicacion] = useState("");
  const [grabando, setGrabando] = useState(false);
  const [ocupado, setOcupado] = useState<"audio" | "aplicar" | null>(null);
  const grabadora = useRef<MediaRecorder | null>(null);
  const trozos = useRef<Blob[]>([]);

  async function empezar() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      trozos.current = [];
      rec.ondataavailable = (e) => e.data.size && trozos.current.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(trozos.current, { type: rec.mimeType || "audio/webm" });
        setOcupado("audio");
        try {
          const form = new FormData();
          form.append("audio", new File([blob], "audio", { type: blob.type }));
          const r = await fetch("/api/cerebro/transcribir", { method: "POST", body: form });
          const b = await r.json().catch(() => ({}));
          if (!r.ok) return toast.error(b.error ?? "No se pudo transcribir");
          setIndicacion((t) => (t.trim() ? `${t.trim()}\n${b.texto}` : b.texto));
        } finally {
          setOcupado(null);
        }
      };
      rec.start();
      grabadora.current = rec;
      setGrabando(true);
    } catch {
      toast.error("No se puede usar el micrófono. Revisa el permiso del navegador.");
    }
  }

  function parar() {
    grabadora.current?.stop();
    setGrabando(false);
  }

  async function aplicar() {
    setOcupado("aplicar");
    try {
      const r = await fetch("/api/cerebro/ajustar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto, indicacion, parte }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) return toast.error(b.error ?? "No se pudo aplicar");
      onNuevo(b.texto);
      setIndicacion("");
      toast.success("Cambio hecho en el cuadro de arriba. Revísalo y pulsa Guardar.");
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
      <p className="text-sm font-medium">Añadir o cambiar algo</p>
      <p className="text-xs text-muted-foreground">
        Escribe o graba lo que quieres que haga distinto (por ejemplo: «agendamos siempre con el enlace, nunca por WhatsApp»). La IA lo
        mete donde toca y deja el resto igual.
      </p>
      <Textarea
        value={indicacion}
        onChange={(e) => setIndicacion(e.target.value)}
        rows={3}
        placeholder="¿Qué quieres añadir o cambiar?"
        className="text-[13px]"
      />
      <div className="flex flex-wrap gap-2">
        {grabando ? (
          <Button size="sm" variant="destructive" className="cursor-pointer" onClick={parar}>
            <Square className="h-3.5 w-3.5" /> Parar y transcribir
          </Button>
        ) : (
          <Button size="sm" variant="outline" className="cursor-pointer" disabled={ocupado !== null} onClick={() => void empezar()}>
            {ocupado === "audio" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mic className="h-3.5 w-3.5" />}
            {ocupado === "audio" ? "Transcribiendo…" : "Grabar audio"}
          </Button>
        )}
        <Button size="sm" className="cursor-pointer" disabled={!indicacion.trim() || ocupado !== null || grabando} onClick={() => void aplicar()}>
          {ocupado === "aplicar" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />} Aplicar a las instrucciones
        </Button>
      </div>
    </div>
  );
}
