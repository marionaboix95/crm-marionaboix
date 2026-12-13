/**
 * Dos vistas para las administradoras de Settervia: la de usuaria (su cuenta, como la ve
 * cualquier cliente) y la de administradora (todo /admin). La vista sale de la ruta, asi
 * un enlace o recargar la pagina nunca dejan la barra lateral en la vista equivocada.
 */
export function esVistaAdmin(pathname: string | null | undefined): boolean {
  return pathname === "/admin" || Boolean(pathname?.startsWith("/admin/"));
}

/** Secciones del panel de administradora (?vista=...). */
export const VISTAS_ADMIN = ["inicio", "ventas", "productos", "clientes", "usuarios"] as const;
export type VistaAdmin = (typeof VISTAS_ADMIN)[number];

export function vistaAdminDe(valor: string | null | undefined): VistaAdmin {
  return (VISTAS_ADMIN as readonly string[]).includes(valor ?? "") ? (valor as VistaAdmin) : "inicio";
}
