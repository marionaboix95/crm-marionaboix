"use client";

import { useEffect, useState } from "react";

/**
 * Quien soy (de /api/team/me), compartido por la barra lateral, la cabecera y el menu
 * del nombre: una sola llamada por carga de pagina en vez de una por componente.
 * Es solo para pintar: el servidor vuelve a comprobar todo en cada ruta.
 */
export interface CuentaSesion {
  tenantId: string;
  nombre: string;
  role: string;
}

export interface Sesion {
  esSuperadmin: boolean;
  esAdmin: boolean;
  tenantId: string | null;
  cuentas: CuentaSesion[];
  /** Administradora mirando una cuenta ajena (solo lectura). */
  vistaAdministradora: boolean;
  nombreCuenta: string | null;
  /** La cuenta original de Mariona: ve lo de Instagram desde Chrome. */
  cuentaOriginal: boolean;
}

let pendiente: Promise<Sesion> | null = null;

function cargarSesion(): Promise<Sesion> {
  pendiente ??= fetch("/api/team/me", { cache: "no-store" })
    .then((r) => r.json().catch(() => null))
    .then(
      (d: {
        esSuperadmin?: boolean;
        member?: { role?: string; tenantId?: string; vistaAdministradora?: boolean } | null;
        cuentas?: CuentaSesion[];
        nombreCuenta?: string | null;
        cuentaOriginal?: boolean;
      } | null) => ({
        esSuperadmin: Boolean(d?.esSuperadmin),
        esAdmin: d?.member?.role === "admin",
        tenantId: d?.member?.tenantId ?? null,
        cuentas: Array.isArray(d?.cuentas) ? d.cuentas : [],
        vistaAdministradora: Boolean(d?.member?.vistaAdministradora),
        nombreCuenta: d?.nombreCuenta ?? null,
        cuentaOriginal: Boolean(d?.cuentaOriginal),
      })
    )
    .catch(() => ({ esSuperadmin: false, esAdmin: false, tenantId: null, cuentas: [], vistaAdministradora: false, nombreCuenta: null, cuentaOriginal: false }));
  return pendiente;
}

export function useSesion(): Sesion | null {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  useEffect(() => {
    let vivo = true;
    void cargarSesion().then((s) => vivo && setSesion(s));
    return () => {
      vivo = false;
    };
  }, []);
  return sesion;
}
