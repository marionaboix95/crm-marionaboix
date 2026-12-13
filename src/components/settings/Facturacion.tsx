"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, CreditCard, Download, FileText, Gift, Info, Moon, Percent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BajaDialog } from "@/components/settings/BajaDialog";
import { OfertaTrimestral } from "@/components/settings/OfertaTrimestral";

interface Factura {
  id: string;
  numero: string | null;
  fecha: string;
  importe: number;
  moneda: string;
  estado: string;
  enlace: string | null;
  pdf: string | null;
}

export interface DatosFacturacion {
  pagosActivos: boolean;
  plan: { id: string; nombre: string };
  estado: string;
  cortesia: boolean;
  suscrita: boolean;
  cancelaAlFinal: boolean;
  hasta: string | null;
  proximoImporte: number | null;
  periodo: "mensual" | "trimestral" | "anual" | null;
  trimestral: { mensual3: number; trimestral: number; ahorro: number } | null;
  planInferior: { id: string; nombre: string; precio: number; mensajesMes: number } | null;
  tarjeta: { marca: string; ultimos4: string; caduca: string } | null;
  facturas: Factura[];
  errorStripe: boolean;
  diasPrueba: number;
  motivosBaja: ReadonlyArray<{ id: string; texto: string }>;
  puedeGestionar: boolean;
  retencion: {
    enPausa: boolean;
    pausaDesde: string | null;
    pausaHasta: string | null;
    descuento: { porcentaje: number; hasta: string | null } | null;
    usada: boolean;
  };
  diasConservar: number;
  ofertas: { descuento: { porcentaje: number; meses: number }; pausa: { precio: number; meses: number } };
}

const ESTADOS: Record<string, { texto: string; tono: "default" | "secondary" | "destructive" | "outline" }> = {
  sin_suscripcion: { texto: "Sin plan", tono: "outline" },
  prueba: { texto: "Prueba gratis", tono: "secondary" },
  activa: { texto: "Activo", tono: "default" },
  impago: { texto: "Pago pendiente", tono: "destructive" },
  pausada: { texto: "Pausado por falta de pago", tono: "destructive" },
  cancelada: { texto: "Cancelado", tono: "outline" },
};

const ESTADO_FACTURA: Record<string, string> = {
  paid: "Pagada",
  open: "Pendiente",
  void: "Anulada",
  uncollectible: "No cobrada",
};

const MARCAS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express" };

export const fecha = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)) : "";
const euros = (n: number, moneda = "eur") =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda.toUpperCase() }).format(n);
const enDias = (iso: string, dias: number) => new Date(new Date(iso).getTime() + dias * 86_400_000).toISOString();
const diasHasta = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : null);

/** Configuracion > Plan y facturacion: como en cualquier aplicacion de pago. */
export function Facturacion() {
  const [d, setD] = useState<DatosFacturacion | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [reactivando, setReactivando] = useState(false);
  const [bajaAbierta, setBajaAbierta] = useState(false);
  const [saliendo, setSaliendo] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/billing/resumen", { cache: "no-store" });
    if (r.ok) setD(await r.json());
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function portal() {
    setAbriendo(true);
    const r = await fetch("/api/billing/portal", { method: "POST" });
    const body = await r.json().catch(() => ({}));
    setAbriendo(false);
    if (!r.ok || !body.url) return toast.error(body.error ?? "No se pudo abrir");
    window.location.assign(body.url);
  }

  async function reactivar() {
    setReactivando(true);
    const r = await fetch("/api/billing/baja", { method: "DELETE" });
    const body = await r.json().catch(() => ({}));
    setReactivando(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo reactivar");
    toast.success("Perfecto, sigues con tu plan.");
    void cargar();
  }

  async function salirDePausa() {
    setSaliendo(true);
    const r = await fetch("/api/billing/retencion", { method: "DELETE" });
    const body = await r.json().catch(() => ({}));
    setSaliendo(false);
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success("¡Ya estás de vuelta! Tu setter vuelve a contestar.");
    void cargar();
  }

  if (!d) return <p className="text-sm text-muted-foreground">Cargando...</p>;

  const estado = d.retencion.enPausa && d.estado === "activa"
    ? { texto: "En pausa", tono: "secondary" as const }
    : ESTADOS[d.estado] ?? { texto: d.estado, tono: "outline" as const };
  const dias = diasHasta(d.hasta);
  const cada = d.periodo === "anual" ? "cada año" : d.periodo === "trimestral" ? "cada 3 meses" : "cada mes";
  const importe = d.proximoImporte !== null ? euros(d.proximoImporte) : null;
  const sinPlan = !d.cortesia && !d.suscrita;
  const puedeDarseDeBaja = d.puedeGestionar && d.pagosActivos && d.suscrita && !d.cortesia && !d.cancelaAlFinal;

  return (
    <div className="grid max-w-3xl gap-6">
      {!d.pagosActivos && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <Info className="h-4 w-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-400" />
          Estamos activando los pagos estos días. Cuando contrates un plan, aquí verás tu prueba gratis, tu tarjeta, el
          próximo cobro y tus facturas.
        </p>
      )}
      {d.errorStripe && (
        <p className="flex items-start gap-2 rounded-xl border p-3 text-sm text-muted-foreground">
          <Info className="h-4 w-4 mt-0.5 shrink-0" />
          Ahora mismo no podemos leer tus datos de pago. Vuelve a entrar en unos minutos.
        </p>
      )}

      {/* Plan actual */}
      <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-muted-foreground">Plan actual</p>
            <p className="text-xl font-semibold">{sinPlan ? "Ninguno" : d.plan.nombre}</p>
          </div>
          <Badge variant={d.cortesia ? "secondary" : estado.tono}>{d.cortesia ? "Regalado" : estado.texto}</Badge>
        </div>

        <ResumenEstado d={d} dias={dias} importe={importe} cada={cada} />
        <AvisoRetencion d={d} />
        {d.trimestral && !d.cancelaAlFinal && (
          <OfertaTrimestral oferta={d.trimestral} puedeGestionar={d.puedeGestionar} onHecho={() => void cargar()} />
        )}

        <div className="flex flex-wrap gap-2">
          {d.cancelaAlFinal && d.suscrita && d.puedeGestionar ? (
            <Button onClick={reactivar} disabled={reactivando}>
              {reactivando ? "Reactivando..." : "Seguir con mi plan"}
            </Button>
          ) : d.retencion.enPausa ? null : (
            <Button render={<Link href="/plan" />} variant={sinPlan ? "default" : "outline"}>
              {sinPlan ? "Ver planes" : "Cambiar de plan"}
            </Button>
          )}
          {d.puedeGestionar && d.pagosActivos && (d.retencion.enPausa || d.retencion.pausaDesde) && (
            <Button onClick={salirDePausa} disabled={saliendo}>
              {saliendo ? "Un momento..." : d.retencion.enPausa ? "Volver ya a mi plan" : "Anular la pausa"}
            </Button>
          )}
          {d.puedeGestionar && d.pagosActivos && (d.tarjeta || d.facturas.length > 0) && (
            <Button variant="outline" onClick={portal} disabled={abriendo}>
              {abriendo ? "Abriendo..." : "Gestionar pago"}
            </Button>
          )}
        </div>
        {!d.puedeGestionar && (
          <p className="text-xs text-muted-foreground">Solo la propietaria de la cuenta puede cambiar el plan y los pagos.</p>
        )}
      </section>

      {/* Metodo de pago */}
      {!d.cortesia && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <CreditCard className="h-4 w-4 text-muted-foreground" />
            Método de pago
          </h2>
          {d.tarjeta ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">
                <strong>{MARCAS[d.tarjeta.marca] ?? d.tarjeta.marca}</strong> terminada en{" "}
                <span className="tabular-nums">{d.tarjeta.ultimos4}</span>
                <span className="text-muted-foreground"> · caduca {d.tarjeta.caduca}</span>
              </p>
              {d.puedeGestionar && d.pagosActivos && (
                <Button variant="ghost" size="sm" onClick={portal} disabled={abriendo}>
                  Cambiar tarjeta
                </Button>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Añades la tarjeta al empezar la prueba. Hoy no se cobra nada: el primer cobro llega cuando terminan los{" "}
              {d.diasPrueba} días gratis, y puedes cancelar antes.
            </p>
          )}
        </section>
      )}

      {/* Facturas */}
      {!d.cortesia && (
        <section className="rounded-2xl border bg-card p-5 shadow-sm space-y-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <FileText className="h-4 w-4 text-muted-foreground" />
            Facturas
          </h2>
          {d.facturas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no tienes facturas. La primera llega con el primer cobro, al acabar la prueba gratis.
            </p>
          ) : (
            <ul className="divide-y">
              {d.facturas.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
                  <span className="w-36">{fecha(f.fecha)}</span>
                  <span className="tabular-nums font-medium">{euros(f.importe, f.moneda)}</span>
                  <span className="text-muted-foreground">{ESTADO_FACTURA[f.estado] ?? f.estado}</span>
                  <span className="ml-auto flex gap-3">
                    {f.enlace && (
                      <a href={f.enlace} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Ver
                      </a>
                    )}
                    {f.pdf && (
                      <a href={f.pdf} className="flex items-center gap-1 text-primary hover:underline">
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground">
            Precios para profesionales y empresas, sin IVA: la factura lleva el NIF o número de IVA que pusiste al pagar.
          </p>
        </section>
      )}

      {/* Baja: a proposito discreta, al final y en texto pequeno */}
      {puedeDarseDeBaja && (
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setBajaAbierta(true)}
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground cursor-pointer"
          >
            Cancelar suscripción
          </button>
          <BajaDialog
            abierto={bajaAbierta}
            onCerrar={() => setBajaAbierta(false)}
            onHecho={() => {
              setBajaAbierta(false);
              void cargar();
            }}
            datos={d}
          />
        </div>
      )}
    </div>
  );
}

/** Pausa o descuento para quedarse en marcha (ver OfertaRetencion). */
function AvisoRetencion({ d }: { d: DatosFacturacion }) {
  const r = d.retencion;
  if (r.enPausa || r.pausaDesde) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-sm">
        <Moon className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
        <span>
          {r.enPausa ? (
            <>Tu setter está en <strong>modo pausa</strong>: no contesta, pero todo sigue guardado y conectado.</>
          ) : (
            <>
              Modo pausa programado desde el <strong>{fecha(r.pausaDesde)}</strong>: hasta entonces todo sigue igual.
            </>
          )}{" "}
          {r.pausaHasta && (
            <>
              El <strong>{fecha(r.pausaHasta)}</strong> vuelve solo a tu plan.
            </>
          )}
        </span>
      </p>
    );
  }
  if (r.descuento) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-primary/5 p-3 text-sm">
        <Percent className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
        <span>
          Tienes un <strong>{r.descuento.porcentaje} % de descuento</strong>
          {r.descuento.hasta ? <> hasta el {fecha(r.descuento.hasta)}</> : null}.
        </span>
      </p>
    );
  }
  return null;
}

function ResumenEstado({ d, dias, importe, cada }: { d: DatosFacturacion; dias: number | null; importe: string | null; cada: string }) {
  if (d.cortesia) {
    return (
      <p className="flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
        <Gift className="h-4 w-4" /> Este plan te lo regalamos: no se te cobra nada.
      </p>
    );
  }
  if (d.cancelaAlFinal && d.suscrita) {
    return (
      <p className="flex items-start gap-2 text-sm">
        <CalendarClock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
        <span>
          Has cancelado tu plan. Puedes seguir usándolo hasta el <strong>{fecha(d.hasta)}</strong> y no se te volverá a
          cobrar. Después guardamos tus datos {d.diasConservar} días por si vuelves; pasado ese plazo se borran. Si cambias
          de idea, pulsa «Seguir con mi plan».
        </span>
      </p>
    );
  }
  switch (d.estado) {
    case "prueba":
      return (
        <div className="space-y-2 text-sm">
          <p className="flex items-start gap-2">
            <CalendarClock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
            <span>
              {dias !== null && dias > 0 ? (
                <>
                  Te quedan <strong>{dias} {dias === 1 ? "día" : "días"}</strong> de prueba gratis (hasta el{" "}
                  {fecha(d.hasta)}).
                </>
              ) : (
                <>Tu prueba gratis termina hoy.</>
              )}
            </span>
          </p>
          <p className="text-muted-foreground">
            Ese día se hará el primer cobro{importe ? ` de ${importe}` : ""} con tu tarjeta, y después {cada}. Si no
            quieres seguir, cancela antes y no se te cobrará nada.
          </p>
        </div>
      );
    case "activa":
      return (
        <p className="flex items-start gap-2 text-sm">
          <CalendarClock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
          <span>
            Próximo cobro{importe ? <>: <strong>{importe}</strong></> : ""} el <strong>{fecha(d.hasta)}</strong>. Se
            renueva solo {cada}.
          </span>
        </p>
      );
    case "impago":
    case "pausada":
      return (
        <p className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          No hemos podido cobrar tu última cuota. Cambia la tarjeta en «Gestionar pago» para que tu setter siga
          contestando.
        </p>
      );
    case "cancelada":
      return (
        <p className="text-sm text-muted-foreground">
          Tu plan terminó. Elige uno para volver a encender tu setter.
          {d.hasta && (
            <>
              {" "}
              Tus datos se guardan hasta el <strong>{fecha(enDias(d.hasta, d.diasConservar))}</strong>: si vuelves antes,
              lo encontrarás todo tal cual. Después se borran.
            </>
          )}
        </p>
      );
    default:
      return (
        <p className="text-sm text-muted-foreground">
          Todavía no tienes plan. Empieza con {d.diasPrueba} días gratis: pones la tarjeta hoy y no se cobra nada hasta
          que acaba la prueba.
        </p>
      );
  }
}
