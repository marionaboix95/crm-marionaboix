"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConexionGhl } from "./ConexionGhl";

interface EstadoCalendario {
  proveedor: "google" | "ghl" | "calendly";
  nombreProveedor: string;
  disponible: boolean;
  conectado: boolean;
  cuenta: string | null;
  estado: string | null;
  error: string | null;
  ultimaCita: string | null;
}

const EXPLICACION: Record<EstadoCalendario["proveedor"], string> = {
  google: "Las reuniones con invitados de tu Google Calendar entran como citas.",
  ghl: "Las citas de los calendarios de tu subcuenta de GoHighLevel entran solas.",
  calendly: "Cada reserva, cambio o cancelación en tu Calendly entra al momento.",
};

const ERRORES: Record<string, string> = {
  permiso: "Solo una administradora de la cuenta puede conectar calendarios.",
  no_configurado: "Este calendario todavía no está disponible.",
  cancelado: "Has cancelado la conexión. Puedes volver a intentarlo cuando quieras.",
  caducado: "La conexión ha caducado. Vuelve a pulsar «Conectar».",
  calendario: "Calendario no válido.",
};

/**
 * Conectar el calendario de reservas con un clic (Google Calendar, GoHighLevel o
 * Calendly). Ver specs/goodwood/calendarios.md.
 */
export function ConectarCalendarios({ esAdmin, onCitasNuevas }: { esAdmin: boolean; onCitasNuevas?: () => void }) {
  const [lista, setLista] = useState<EstadoCalendario[] | null>(null);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const avisar = useRef(onCitasNuevas);
  useEffect(() => {
    avisar.current = onCitasNuevas;
  }, [onCitasNuevas]);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/calendarios", { cache: "no-store" });
    if (r.ok) setLista((await r.json()).calendarios);
  }, []);

  useEffect(() => {
    // Mensaje de vuelta del clic «Conectar» (?conectado=... o ?error=...).
    const q = new URLSearchParams(window.location.search);
    const conectado = q.get("conectado");
    const error = q.get("error");
    if (conectado) toast.success("Calendario conectado. Las citas nuevas entrarán solas.");
    if (error) toast.error(q.get("detalle") || ERRORES[error] || "No se pudo conectar el calendario.");
    if (conectado || error) window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      await cargar();
      // Google no avisa: se le pregunta al abrir el Calendario.
      const r = await fetch("/api/calendarios/sincronizar", { method: "POST" }).catch(() => null);
      if (r?.ok && (await r.json()).nuevas > 0) avisar.current?.();
    })();
  }, [cargar]);

  async function quitar(c: EstadoCalendario) {
    if (!confirm(`¿Desconectar ${c.nombreProveedor}? Las citas que ya entraron se quedan; las nuevas dejarán de llegar.`)) return;
    setTrabajando(c.proveedor);
    const r = await fetch(`/api/calendarios/${c.proveedor}`, { method: "DELETE" });
    setTrabajando(null);
    if (!r.ok) return toast.error("No se pudo desconectar");
    toast.success(`${c.nombreProveedor} desconectado`);
    void cargar();
  }

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2">
        <CalendarDays className="size-5 text-primary" />
        <h2 className="font-semibold">Conecta tu calendario</h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Conecta el calendario donde tus leads reservan la llamada. Cada cita aparece aquí, se une a su contacto y el
        lead pasa a «Agendado».
      </p>

      {!lista ? (
        <Loader2 className="mt-4 size-4 animate-spin" />
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {lista.map((c) => (
            <div key={c.proveedor} className="flex flex-col rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <p className="font-medium">{c.nombreProveedor}</p>
                {c.conectado && c.estado !== "error" && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3" /> Conectado
                  </span>
                )}
                {c.estado === "error" && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400">
                    <TriangleAlert className="size-3" /> Revisar
                  </span>
                )}
              </div>
              <p className="mt-1 flex-1 text-xs text-muted-foreground">{EXPLICACION[c.proveedor]}</p>
              {c.conectado && c.cuenta && <p className="mt-2 truncate text-xs">Cuenta: {c.cuenta}</p>}
              {c.error && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{c.error}</p>}
              <div className="mt-3">
                {!c.disponible ? (
                  <Button size="sm" variant="outline" disabled className="w-full">
                    Muy pronto
                  </Button>
                ) : !esAdmin ? (
                  <p className="text-xs text-muted-foreground">
                    {c.conectado ? "Conectado por tu equipo." : "Pide a una administradora de la cuenta que lo conecte."}
                  </p>
                ) : c.conectado ? (
                  <div className="flex gap-2">
                    {c.estado === "error" && (
                      <Button size="sm" className="flex-1" nativeButton={false} render={<a href={`/api/calendarios/${c.proveedor}/conectar`} />}>
                        Volver a conectar
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 cursor-pointer"
                      disabled={trabajando === c.proveedor}
                      onClick={() => quitar(c)}
                    >
                      Desconectar
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" className="w-full" nativeButton={false} render={<a href={`/api/calendarios/${c.proveedor}/conectar`} />}>
                    Conectar
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {esAdmin && (
        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-muted-foreground">
            ¿Usas GoHighLevel y prefieres conectarlo con un workflow? Hazlo con una URL
          </summary>
          <div className="mt-3">
            <ConexionGhl />
          </div>
        </details>
      )}
    </section>
  );
}
