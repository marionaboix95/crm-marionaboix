"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  AtSign,
  CreditCard,
  DollarSign,
  Flame,
  Gift,
  Package,
  Wallet,
  Eye,
  KeyRound,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/PageHeader";
import { NuevoUsuarioDialog } from "./NuevoUsuarioDialog";
import { ClaveTemporalDialog } from "./ClaveTemporalDialog";
import { PlanCuentaDialog } from "./PlanCuentaDialog";
import { EstadoStripe } from "./EstadoStripe";
import { AltasPendientes } from "./AltasPendientes";
import { PanelVentas, type VistaVentas } from "./ventas/PanelVentas";
import { cn } from "@/lib/utils";

export interface CuentaAdmin {
  tenantId: string;
  nombre: string;
  rol: string;
  plan: string;
  acompanamiento: boolean;
  acompanamientoSolicitado: string | null;
  montaje: string | null;
  cortesia: boolean;
  estadoPago: string;
  precioMes: number;
  /** Cuenta adicional: nombre de la cuenta principal que la paga. */
  principal: string | null;
  cuentasExtra: number;
  estado: string;
  instagram: boolean;
  facebook: boolean;
  iaActiva: boolean;
  contactos: number;
  mensajesIaMes: number;
  limiteMes: number | null;
  costeEstimadoMes: number;
  campanas: number;
  entregas30: number;
}

export interface UsuarioAdmin {
  id: string;
  email: string;
  nombre: string | null;
  activo: boolean;
  esSuperadmin: boolean;
  debeCambiarClave: boolean;
  claveTemporalCaduca: string | null;
  ultimoAcceso: string | null;
  creado: string;
  cuentas: CuentaAdmin[];
}

const PLAN_NOMBRE: Record<string, string> = {
  sin_plan: "sin plan",
  inicio: "Inicio",
  basico: "Básico",
  pro: "Pro",
  premium: "Premium",
  interno: "Interno",
};

const PAGO: Record<string, { texto: string; tono: string }> = {
  sin_suscripcion: { texto: "sin pago", tono: "text-muted-foreground" },
  prueba: { texto: "en prueba", tono: "text-sky-700" },
  activa: { texto: "pagando", tono: "text-emerald-700" },
  impago: { texto: "pago fallido", tono: "text-red-700 font-medium" },
  pausada: { texto: "pausada por impago", tono: "text-red-700 font-medium" },
  cancelada: { texto: "cancelada", tono: "text-muted-foreground" },
};

const eur = (n: number) =>
  new Intl.NumberFormat("es", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" }).format(n);

const ROLES: Record<string, string> = {
  propietaria: "Propietaria",
  administrador: "Administrador",
  equipo: "Equipo",
  lectura: "Solo lectura",
};

function hace(iso: string | null): string {
  if (!iso) return "Nunca";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return "Ahora";
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "Ayer" : `Hace ${d} dias`;
}

function estadoDe(u: UsuarioAdmin): { texto: string; tono: "ok" | "aviso" | "mal" } {
  if (!u.activo) return { texto: "Desactivado", tono: "mal" };
  if (u.debeCambiarClave) {
    const caducada = u.claveTemporalCaduca && new Date(u.claveTemporalCaduca).getTime() < Date.now();
    return caducada
      ? { texto: "Clave temporal caducada", tono: "mal" }
      : { texto: "Pendiente de primer acceso", tono: "aviso" };
  }
  return { texto: "Activo", tono: "ok" };
}

/** Pestañas del panel (como Hotmart: inicio, ventas, productos), mas clientes y usuarios. */
const PESTANAS: Array<[VistaVentas | "usuarios", string, typeof Users]> = [
  ["inicio", "Inicio", Flame],
  ["ventas", "Ventas", DollarSign],
  ["productos", "Productos", Package],
  ["clientes", "Clientes", Wallet],
  ["usuarios", "Usuarios", Users],
];

export function PanelAdministradora({ miId }: { miId: string }) {
  const [pestana, setPestana] = useState<VistaVentas | "usuarios">("inicio");
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[] | null>(null);
  const [correoActivo, setCorreoActivo] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [nuevaAdmin, setNuevaAdmin] = useState(false);
  const [claveDe, setClaveDe] = useState<UsuarioAdmin | null>(null);
  const [planDe, setPlanDe] = useState<CuentaAdmin | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/admin/usuarios", { cache: "no-store" });
    if (!r.ok) {
      toast.error("No se pudo cargar la lista de usuarios");
      setUsuarios([]);
      return;
    }
    const datos = await r.json();
    setUsuarios(datos.usuarios ?? []);
    setCorreoActivo(Boolean(datos.correoActivo));
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function marcarMontaje(c: CuentaAdmin) {
    if (!window.confirm(`¿Marcar como hecho el montaje de ${c.nombre}?`)) return;
    const r = await fetch(`/api/admin/cuentas/${c.tenantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ montajeHecho: true }),
    });
    if (!r.ok) return toast.error("No se pudo marcar");
    toast.success("Montaje marcado como hecho");
    void cargar();
  }

  async function verPorDentro(c: CuentaAdmin) {
    const r = await fetch("/api/admin/ver-cuenta", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId: c.tenantId }),
    });
    if (!r.ok) return toast.error("No se pudo abrir la cuenta");
    window.location.assign("/pipeline");
  }

  async function cambiarAdministradora(u: UsuarioAdmin) {
    if (u.esSuperadmin && !window.confirm(`¿Quitar a ${u.nombre || u.email} el acceso de administradora?`)) return;
    const r = await fetch(`/api/admin/usuarios/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ esSuperadmin: !u.esSuperadmin }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success(u.esSuperadmin ? "Ya no es administradora" : "Ahora es administradora");
    void cargar();
  }

  async function cambiarActivo(u: UsuarioAdmin) {
    const r = await fetch(`/api/admin/usuarios/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activo: !u.activo }),
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) return toast.error(body.error ?? "No se pudo cambiar");
    toast.success(u.activo ? "Usuario desactivado" : "Usuario activado");
    void cargar();
  }

  const lista = usuarios ?? [];
  const cuentasUnicas = new Map<string, CuentaAdmin>();
  for (const u of lista) for (const c of u.cuentas) cuentasUnicas.set(c.tenantId, c);
  const cuentas = [...cuentasUnicas.values()];
  const impagos = cuentas.filter((c) => !c.cortesia && (c.estadoPago === "impago" || c.estadoPago === "pausada")).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Panel de administradora" subtitle="Ventas, productos, clientes y usuarios de Settervia" />

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="Secciones del panel">
        {PESTANAS.map(([id, nombre, Icono]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPestana(id)}
            aria-current={pestana === id ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium cursor-pointer transition-colors",
              pestana === id ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-muted"
            )}
          >
            <Icono className="h-4 w-4" />
            {nombre}
          </button>
        ))}
      </nav>

      {pestana !== "usuarios" && <PanelVentas vista={pestana} />}

      <div className={cn("space-y-6", pestana !== "usuarios" && "hidden")}>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setNuevo(true)} className="cursor-pointer">
          <UserPlus className="h-4 w-4 mr-1.5" />
          Nuevo usuario
        </Button>
        <Button variant="outline" onClick={() => setNuevaAdmin(true)} className="cursor-pointer">
          <ShieldCheck className="h-4 w-4 mr-1.5" />
          Nueva administradora
        </Button>
        <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
          <ArrowRightLeft className="h-4 w-4 mr-1.5" />
          Ir a mi panel de usuaria
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Dato icono={Users} titulo="Usuarios" valor={lista.length} />
        <Dato icono={Users} titulo="Cuentas" valor={cuentas.length} />
        <Dato icono={AtSign} titulo="Con Instagram" valor={cuentas.filter((c) => c.instagram).length} />
        <Dato icono={Sparkles} titulo="Con IA activa" valor={cuentas.filter((c) => c.iaActiva).length} />
        <Dato icono={CreditCard} titulo="Pagos fallidos" valor={impagos} />
        <Dato icono={Gift} titulo="Cuentas regaladas" valor={cuentas.filter((c) => c.cortesia).length} />
        <Dato icono={Users} titulo="Con acompanamiento" valor={cuentas.filter((c) => c.acompanamiento).length} />
        <Dato
          icono={Users}
          titulo="Piden llamada"
          valor={cuentas.filter((c) => !c.acompanamiento && c.acompanamientoSolicitado).length}
        />
        {cuentas.some((c) => c.montaje) && (
          <Dato icono={Users} titulo="Montajes por hacer" valor={cuentas.filter((c) => c.montaje === "pagado").length} />
        )}
      </div>

      <AltasPendientes />
      <EstadoStripe />

      {usuarios === null ? (
        <p className="text-sm text-muted-foreground">Cargando usuarios...</p>
      ) : (
        <div className="space-y-3">
          {lista.map((u) => {
            const estado = estadoDe(u);
            return (
              <div key={u.id} className={cn("rounded-xl border bg-card p-4 shadow-sm", !u.activo && "opacity-60")}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">
                      {u.nombre || u.email.split("@")[0]}
                      {u.esSuperadmin && (
                        <Badge variant="secondary" className="ml-2 align-middle">
                          Administradora
                        </Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium",
                      estado.tono === "ok" && "bg-emerald-500/10 text-emerald-700",
                      estado.tono === "aviso" && "bg-amber-500/15 text-amber-700",
                      estado.tono === "mal" && "bg-red-500/10 text-red-700"
                    )}
                  >
                    {estado.texto}
                  </span>
                </div>

                <div className="mt-3 grid gap-2">
                  {u.cuentas.length === 0 && (
                    <p className="text-xs text-muted-foreground">Sin cuenta</p>
                  )}
                  {u.cuentas.map((c) => (
                    <div
                      key={c.tenantId}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs"
                    >
                      <span className="font-medium">{c.nombre}</span>
                      <span className="text-muted-foreground">{ROLES[c.rol] ?? c.rol}</span>
                      {c.principal ? (
                        <span className="text-sky-700">Cuenta adicional de {c.principal} (comparte su plan)</span>
                      ) : (
                        <span className="text-muted-foreground">
                          Plan: {PLAN_NOMBRE[c.plan] ?? c.plan}
                          {c.precioMes > 0 && ` · ${eur(c.precioMes)}/mes`}
                          {c.cuentasExtra > 0 && ` · ${c.cuentasExtra} ${c.cuentasExtra === 1 ? "cuenta extra" : "cuentas extra"}`}
                        </span>
                      )}
                      {c.acompanamiento && <span className="text-primary font-medium">con acompanamiento</span>}
                      {c.montaje === "pagado" && (
                        <button
                          type="button"
                          onClick={() => marcarMontaje(c)}
                          className="rounded bg-primary/15 px-1.5 text-primary font-medium cursor-pointer"
                        >
                          montaje express pagado · marcar hecho
                        </button>
                      )}
                      {c.montaje === "hecho" && <span className="text-emerald-700">montaje hecho</span>}
                      {!c.acompanamiento && c.acompanamientoSolicitado && (
                        <span className="rounded bg-amber-500/15 px-1.5 text-amber-800 font-medium">
                          pide llamada de acompanamiento
                        </span>
                      )}
                      {c.plan !== "interno" &&
                        (c.cortesia ? (
                          <span className="text-emerald-700 font-medium">regalado</span>
                        ) : (
                          <span className={PAGO[c.estadoPago]?.tono}>{PAGO[c.estadoPago]?.texto ?? c.estadoPago}</span>
                        ))}
                      <span className={c.instagram ? "text-emerald-700" : "text-muted-foreground"}>
                        Instagram {c.instagram ? "conectado" : "no"}
                      </span>
                      <span className={c.iaActiva ? "text-emerald-700" : "text-muted-foreground"}>
                        IA {c.iaActiva ? "activa" : "apagada"}
                      </span>
                      <span className="text-muted-foreground">{c.contactos} contactos</span>
                      <span className="text-muted-foreground">
                        {c.campanas} {c.campanas === 1 ? "palabra clave" : "palabras clave"} · {c.entregas30} {c.entregas30 === 1 ? "documento entregado" : "documentos entregados"} (30 d)
                      </span>
                      <span className="text-muted-foreground">
                        IA este mes: {c.mensajesIaMes.toLocaleString("es")}
                        {c.limiteMes === null ? "" : ` / ${c.limiteMes.toLocaleString("es")}`} · ~{c.costeEstimadoMes.toLocaleString("es", { style: "currency", currency: "EUR" })}
                      </span>
                      <button
                        type="button"
                        onClick={() => verPorDentro(c)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 font-medium cursor-pointer hover:bg-muted"
                      >
                        <Eye className="h-3 w-3" /> Ver por dentro
                      </button>
                      {c.plan !== "interno" && (
                        <button
                          type="button"
                          onClick={() => setPlanDe(c)}
                          className="rounded-md border bg-background px-2 py-0.5 font-medium cursor-pointer hover:bg-muted"
                        >
                          Cambiar plan
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-muted-foreground">Ultimo acceso: {hace(u.ultimoAcceso)}</p>
                  {u.id !== miId && (
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => cambiarAdministradora(u)} className="cursor-pointer">
                        <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                        {u.esSuperadmin ? "Quitar administradora" : "Hacer administradora"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setClaveDe(u)} className="cursor-pointer">
                        <KeyRound className="h-3.5 w-3.5 mr-1" />
                        Clave temporal
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => cambiarActivo(u)} className="cursor-pointer">
                        {u.activo ? (
                          <>
                            <UserX className="h-3.5 w-3.5 mr-1" />
                            Desactivar
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 mr-1" />
                            Activar
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-muted-foreground max-w-2xl">
        Aqui ves los datos de gestion (usuarios, planes, canales y uso). Con «Ver por dentro» entras
        en una cuenta en solo lectura, para dar soporte: puedes mirarlo todo, pero no cambiar ni enviar
        nada. Las conversaciones y contactos de cada cliente son suyos: entra solo cuando haga falta.
      </p>

      </div>

      <NuevoUsuarioDialog
        abierto={nuevo}
        correoActivo={correoActivo}
        onCerrar={() => setNuevo(false)}
        onCreado={() => {
          setNuevo(false);
          void cargar();
        }}
      />
      <NuevoUsuarioDialog
        administradora
        abierto={nuevaAdmin}
        correoActivo={correoActivo}
        onCerrar={() => setNuevaAdmin(false)}
        onCreado={() => {
          setNuevaAdmin(false);
          void cargar();
        }}
      />
      <PlanCuentaDialog cuenta={planDe} onCerrar={() => setPlanDe(null)} onHecho={() => void cargar()} />
      <ClaveTemporalDialog usuario={claveDe} onCerrar={() => setClaveDe(null)} onHecho={() => void cargar()} />
    </div>
  );
}

function Dato({
  icono: Icono,
  titulo,
  valor,
}: {
  icono: React.ComponentType<{ className?: string }>;
  titulo: string;
  valor: number | string;
}) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icono className="h-3.5 w-3.5" />
        {titulo}
      </div>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}
