"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AtSign, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface Cuenta {
  id: string;
  nombre: string;
  esPrincipal: boolean;
  instagram: boolean;
  facebook: boolean;
  sinPlaza: boolean;
  puedeEntrar: boolean;
}

interface Datos {
  esPrincipal: boolean;
  nombrePrincipal: string;
  plan: string;
  capacidad: { incluidas: number; extra: number; usadas: number; total: number; hayHueco: boolean; puedeComprarExtra: boolean; planSinExtras?: boolean };
  cuentas: Cuenta[];
  tieneSuscripcion: boolean;
  cortesia: boolean;
  pagosActivos: boolean;
  puedeGestionar: boolean;
  extra: { precio: number; periodo: string; respuestas: number; maximo: number };
}

const num = (n: number) => new Intl.NumberFormat("es", { useGrouping: "always" }).format(n);

/** «Tus cuentas»: las cuentas de Instagram + Facebook del plan, añadir una y quitarla. */
export function CuentasDelPlan() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/cuentas-grupo", { cache: "no-store" });
    if (r.ok) setDatos(await r.json());
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  if (!datos || datos.plan === "sin_plan") return null;
  const { capacidad: cap, extra } = datos;
  const hayQuePagar = !cap.hayHueco;
  const puedePagar = datos.pagosActivos && datos.tieneSuscripcion && !datos.cortesia && cap.puedeComprarExtra;

  async function entrar(id: string) {
    setOcupado(id);
    const r = await fetch("/api/cuenta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenantId: id }) });
    if (!r.ok) {
      setOcupado(null);
      return toast.error("No se pudo cambiar de cuenta");
    }
    window.location.assign("/");
  }

  async function crear() {
    setOcupado("crear");
    const r = await fetch("/api/cuentas-grupo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, confirmaPago: hayQuePagar && acepto }),
    });
    const b = await r.json().catch(() => ({}));
    setOcupado(null);
    if (!r.ok) return toast.error(b.error ?? "No se pudo crear la cuenta");
    toast.success(b.cobrada ? "Cuenta extra añadida a tu plan. Entra en ella para conectar su Instagram." : "Cuenta creada. Entra en ella para conectar su Instagram.");
    setAbierto(false);
    setNombre("");
    setAcepto(false);
    void cargar();
  }

  async function quitar(c: Cuenta) {
    const aviso = `¿Quitar la cuenta «${c.nombre}»? La IA deja de contestar en ella y desaparece de tu lista. Sus datos se guardan por si la recuperas escribiéndonos.`
      + (cap.extra > 0 ? " Si era una cuenta extra, dejará de cobrarse." : "");
    if (!window.confirm(aviso)) return;
    setOcupado(c.id);
    const r = await fetch(`/api/cuentas-grupo/${c.id}`, { method: "DELETE" });
    const b = await r.json().catch(() => ({}));
    setOcupado(null);
    if (!r.ok) return toast.error(b.error ?? "No se pudo quitar");
    toast.success(b.descontada ? "Cuenta quitada y cuenta extra dada de baja" : "Cuenta quitada");
    void cargar();
  }

  return (
    <div id="cuentas" className="rounded-2xl border bg-card p-5 shadow-sm space-y-4 scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold flex items-center gap-2">
            <AtSign className="h-4 w-4 text-primary" /> Tus cuentas de Instagram y Facebook
          </p>
          <p className="text-sm text-muted-foreground">
            Usas {cap.usadas} de {cap.total} {cap.total === 1 ? "cuenta" : "cuentas"}
            {cap.extra > 0 && ` (${cap.incluidas} del plan + ${cap.extra} extra)`}. Cada una tiene su cerebro y su CRM, y
            todas comparten las respuestas del plan.
          </p>
        </div>
        {datos.esPrincipal && datos.puedeGestionar && !abierto && (
          <Button variant="outline" className="cursor-pointer" onClick={() => setAbierto(true)}>
            <Plus className="h-4 w-4" /> Añadir cuenta
          </Button>
        )}
      </div>

      <ul className="divide-y rounded-xl border">
        {datos.cuentas.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
            <span className="font-medium">{c.nombre}</span>
            {c.esPrincipal && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">Principal</span>}
            <span className="text-xs text-muted-foreground">
              {c.instagram ? "Instagram ✓" : "Instagram sin conectar"} · {c.facebook ? "Facebook ✓" : "Facebook sin conectar"}
            </span>
            {c.sinPlaza && <span className="text-xs text-red-600">Sin plaza en el plan: la IA no contesta</span>}
            <span className="ml-auto flex gap-2">
              {c.puedeEntrar && (
                <Button size="sm" variant="ghost" className="cursor-pointer" disabled={ocupado !== null} onClick={() => entrar(c.id)}>
                  {ocupado === c.id && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
                </Button>
              )}
              {!c.esPrincipal && datos.esPrincipal && datos.puedeGestionar && (
                <Button size="sm" variant="ghost" className="cursor-pointer text-red-600" disabled={ocupado !== null} onClick={() => quitar(c)} aria-label={`Quitar ${c.nombre}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>

      {abierto && (
        <div className="rounded-xl border p-4 space-y-3">
          <label className="block text-sm font-medium">
            Nombre de la cuenta
            <Input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Por ejemplo, el nombre de tu otra marca" className="mt-1" maxLength={120} />
          </label>
          {hayQuePagar ? (
            puedePagar ? (
              <label className={cn("flex items-start gap-2 text-sm rounded-lg bg-muted/50 p-3")}>
                <input type="checkbox" className="mt-1" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
                <span>
                  Añadir una <strong>cuenta extra por {extra.precio} € al {extra.periodo}</strong> (sin IVA) a mi plan, con{" "}
                  {num(extra.respuestas)} respuestas más al mes. Si tu plan ya está en marcha, hoy se cobra la parte proporcional
                  hasta tu próxima factura. Puedes quitarla cuando quieras.
                </span>
              </label>
            ) : (
              <p className="text-sm text-muted-foreground">
                {cap.planSinExtras
                  ? "Tu plan no incluye cuentas extra. Para conectar otra cuenta, pásate al Básico o a uno mayor."
                  : !cap.puedeComprarExtra
                  ? `Has llegado al máximo de ${extra.maximo} cuentas extra. Escríbenos y te preparamos el plan para agencias.`
                  : !datos.pagosActivos
                    ? "Las cuentas extra se podrán contratar muy pronto."
                    : "La cuenta extra se cobra junto con tu plan: activa primero el pago del plan."}
              </p>
            )
          ) : (
            <p className="text-sm text-muted-foreground">Esta cuenta está incluida en tu plan: no se cobra nada más.</p>
          )}
          <div className="flex gap-2">
            <Button
              className="cursor-pointer"
              disabled={ocupado !== null || nombre.trim().length < 2 || (hayQuePagar && (!puedePagar || !acepto))}
              onClick={crear}
            >
              {ocupado === "crear" && <Loader2 className="h-4 w-4 animate-spin" />}
              {hayQuePagar ? `Añadir y pagar ${extra.precio} €/${extra.periodo}` : "Crear cuenta"}
            </Button>
            <Button variant="ghost" className="cursor-pointer" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
