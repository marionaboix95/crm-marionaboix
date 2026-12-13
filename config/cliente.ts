import { definirConfig } from "@/lib/config/schema";
import modulos from "./modulos.json";
import cerebro from "./cerebro";

/**
 * CONFIGURACION DEL CLIENTE — zona del cliente, no del nucleo.
 *
 * Todo lo que distingue a esta instancia vive aqui: marca, pipeline, campos del
 * contacto, agente y modulos activos. Cambiar este archivo (y los assets de
 * public/marca/) es la unica forma prevista de personalizar el CRM; el nucleo (src/)
 * no se toca. El esquema completo esta en src/lib/config/schema.ts.
 *
 * Para una plantilla de nicho: importar la plantilla y extenderla, por ejemplo
 *   import { plantillaInmobiliaria } from "./plantillas/inmobiliaria";
 *   export default definirConfig({ ...plantillaInmobiliaria, marca: { ... } });
 */
export default definirConfig({
  marca: {
    nombre: "Settervia",
    nombreCorto: "Settervia",
    descripcion: "Tu setter de IA para Instagram y Facebook, con tu CRM de ventas.",
    logo: "/marca/logo.png",
    icono: "/marca/icono.png",
    // Paleta Settervia: coral de la marca sobre azul noche (modo claro y oscuro).
    // #D23E1A es el coral del logo (#F2542D) un punto mas oscuro, para que el texto
    // blanco de los botones se lea bien (contraste AA).
    colorPrimario: "#D23E1A",
    colorSidebar: "#141C33",
  },

  idioma: "es",
  moneda: "EUR",
  // La del negocio del cliente, no la tuya: decide el dia que el agente le nombra a
  // quien escribe de noche. America/Mexico_City, America/Bogota, Europe/Madrid...
  zonaHoraria: "Europe/Madrid",

  roles: {
    etiquetaAsesor: "Asesor",
  },

  pipeline: {
    nombre: "Setter Instagram",
    etapas: [
      { clave: "mensaje_enviado", nombre: "Mensaje enviado", color: "#94a3b8" },
      { clave: "ha_contestado", nombre: "Ha contestado", color: "#6366f1" },
      { clave: "en_conversacion", nombre: "En conversación", color: "#8b5cf6" },
      { clave: "cualificado", nombre: "Cualificado", color: "#0ea5e9" },
      { clave: "enlace_enviado", nombre: "Enlace enviado", color: "#f59e0b" },
      { clave: "pendiente_agendar", nombre: "Pendiente de agendar", color: "#f97316" },
      { clave: "agendado", nombre: "Agendado", color: "#10b981", ganada: true },
      { clave: "hablo_equipo", nombre: "Ya habló con el equipo", color: "#14b8a6" },
      { clave: "sin_respuesta", nombre: "Sin respuesta", color: "#64748b" },
      { clave: "no_encaja", nombre: "No encaja", color: "#ef4444", perdida: true },
      { clave: "no_contesta", nombre: "No contesta", color: "#be123c", perdida: true },
    ],
  },

  contacto: {
    // Campos propios del negocio. Ejemplo:
    // { clave: "presupuesto", etiqueta: "Presupuesto", tipo: "numero", enTabla: true,
    //   agente: { descripcion: "presupuesto maximo del cliente" } },
    campos: [],
  },

  agente: {
    nombre: "Mariona",
    // El cerebro del panel GoodWood MJ (config/cerebro.ts).
    prompt: cerebro,
    modelo: "anthropic/claude-haiku-5.5",
    mensajeDerivacion: "Dame un momentito que lo miro y te digo 🥰",
  },

  modulos: {
    nucleo: {
      automatizaciones: true,
      actividades: true,
      plantillas: true,
      push: true,
      reportes: true,
      simulador: true,
    },
    // Carpetas de modules/ activas en esta instancia: se editan en config/modulos.json
    // (lo leen tambien el runner de migraciones y el generador del registro).
    activos: modulos.activos,
  },
});
