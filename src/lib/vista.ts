/**
 * Dos vistas para las administradoras de Settervia: la de usuaria (su cuenta, como la ve
 * cualquier cliente) y la de administradora (todo /admin). La vista sale de la ruta, asi
 * un enlace o recargar la pagina nunca dejan la barra lateral en la vista equivocada.
 */
export function esVistaAdmin(pathname: string | null | undefined): boolean {
  return pathname === "/admin" || Boolean(pathname?.startsWith("/admin/"));
}

/**
 * Menu de la vista de administradora (como el de Hotmart, con desplegables). Cada
 * seccion es /admin?vista=<id>. Solo secciones con datos reales del CRM.
 */
export const MENU_ADMIN = [
  { id: "inicio", nombre: "Inicio" },
  {
    grupo: "ventas",
    nombre: "Ventas",
    hijos: [
      { id: "ventas", nombre: "Gestión de ventas" },
      { id: "suscripciones", nombre: "Suscripciones" },
      { id: "cobros_fallidos", nombre: "Cobros fallidos" },
      { id: "reembolsos", nombre: "Reembolsos" },
    ],
  },
  { grupo: "productos", nombre: "Productos", hijos: [{ id: "productos", nombre: "Planes y extras" }] },
  {
    grupo: "clientes",
    nombre: "Clientes",
    hijos: [
      { id: "clientes", nombre: "Cuentas e ingresos" },
      { id: "usuarios", nombre: "Usuarios" },
      { id: "acompanamiento", nombre: "Altas y acompañamiento" },
    ],
  },
  {
    grupo: "uso",
    nombre: "Uso y costes",
    hijos: [
      { id: "resultados", nombre: "Resultados de los clientes" },
      { id: "uso_ia", nombre: "Uso de la IA" },
      { id: "costes", nombre: "Costes y margen" },
      { id: "canales", nombre: "Canales y palabras clave" },
    ],
  },
  {
    grupo: "herramientas",
    nombre: "Herramientas",
    hijos: [
      { id: "stripe", nombre: "Cobros con Stripe" },
      { id: "sistema", nombre: "Estado del sistema" },
    ],
  },
] as const;

type Menu = typeof MENU_ADMIN;
type Hoja<T> = T extends { id: infer I } ? I : T extends { hijos: readonly (infer H)[] } ? (H extends { id: infer J } ? J : never) : never;
export type VistaAdmin = Hoja<Menu[number]>;

export const VISTAS_ADMIN: VistaAdmin[] = MENU_ADMIN.flatMap((e) =>
  "hijos" in e ? e.hijos.map((h) => h.id) : [e.id]
) as VistaAdmin[];

export function vistaAdminDe(valor: string | null | undefined): VistaAdmin {
  return (VISTAS_ADMIN as string[]).includes(valor ?? "") ? (valor as VistaAdmin) : "inicio";
}

export function nombreVistaAdmin(v: VistaAdmin): string {
  for (const e of MENU_ADMIN) {
    if ("hijos" in e) {
      const h = e.hijos.find((x) => x.id === v);
      if (h) return h.nombre;
    } else if (e.id === v) return e.nombre;
  }
  return "Panel de administradora";
}

/** Grupo del menu al que pertenece una seccion (para abrir su desplegable). */
export function grupoDeVista(v: VistaAdmin): string | null {
  for (const e of MENU_ADMIN) if ("hijos" in e && e.hijos.some((h) => h.id === v)) return e.grupo;
  return null;
}
