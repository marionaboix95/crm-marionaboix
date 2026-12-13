/**
 * Modo claro / oscuro / el del sistema. Lo elige cada persona y se guarda en su
 * navegador (localStorage). El script de SCRIPT_TEMA se ejecuta en <head> antes de
 * pintar, asi no hay destello del tema equivocado.
 */
export type Tema = "claro" | "oscuro" | "sistema";
export const CLAVE_TEMA = "gw_tema";

export const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("${CLAVE_TEMA}")||"claro";var d=t==="oscuro"||(t==="sistema"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export function aplicarTema(tema: Tema) {
  const oscuro =
    tema === "oscuro" || (tema === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", oscuro);
}

export function leerTema(): Tema {
  try {
    const t = localStorage.getItem(CLAVE_TEMA);
    return t === "oscuro" || t === "sistema" ? t : "claro";
  } catch {
    return "claro";
  }
}

export function guardarTema(tema: Tema) {
  try {
    localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    /* navegador sin almacenamiento: se aplica solo en esta pestaña */
  }
  aplicarTema(tema);
}
