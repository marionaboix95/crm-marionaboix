import { describe, expect, it } from "vitest";
import {
  bloqueParaIA,
  campanaParaComentario,
  codigoEnlace,
  datosQueFaltan,
  palabrasRepetidas,
  renderMensaje,
  validarCampana,
} from "../src/lib/lead-magnet-reglas";
import { ponerEnlace } from "../src/lib/lead-magnet-propuesta";
import { LEAD_MAGNETS } from "../config/planes";

const base = {
  nombre: "la guía de los 5 errores",
  palabras: "GUÍA",
  recursoTipo: "enlace",
  recursoUrl: "https://drive.google.com/file/d/abc",
  mensaje: "Holaa{nombre}! Aquí la tienes 👉 {enlace}\n\nY ahora mismo ya vendes por Instagram?",
};

describe("campañas de lead magnet: validar", () => {
  it("acepta una campaña con enlace y entrega directa", () => {
    const r = validarCampana(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.campana.palabras).toBe("GUÍA");
      expect(r.campana.despues).toBe("setting");
      expect(r.campana.pedirDatos).toEqual([]);
    }
  });

  it("pide nombre, palabra, documento y mensaje", () => {
    expect(validarCampana({ ...base, nombre: "" }).ok).toBe(false);
    expect(validarCampana({ ...base, palabras: " , " }).ok).toBe(false);
    expect(validarCampana({ ...base, recursoUrl: "drive.google.com" }).ok).toBe(false);
    expect(validarCampana({ ...base, recursoTipo: "archivo", archivoKey: "" }).ok).toBe(false);
    expect(validarCampana({ ...base, mensaje: "" }).ok).toBe(false);
  });

  it("el primer mensaje acaba en pregunta (si no contestan, Meta no deja seguir)", () => {
    expect(validarCampana({ ...base, mensaje: "Aquí la tienes {enlace}" }).ok).toBe(false);
    expect(validarCampana({ ...base, mensaje: "Te la paso! A qué email te la envío? 😊" }).ok).toBe(true);
  });

  it("si pide datos, el primer mensaje no lleva el enlace", () => {
    expect(validarCampana({ ...base, pedirDatos: ["email"] }).ok).toBe(false);
    const r = validarCampana({ ...base, pedirDatos: ["email", "raro"], mensaje: "Te la paso! A qué email te la envío?" });
    expect(r.ok && r.campana.pedirDatos).toEqual(["email"]);
  });
});

describe("campañas de lead magnet: comentarios y mensajes", () => {
  const campanas = [
    { id: 1, activa: false, palabras: "guia" },
    { id: 2, activa: true, palabras: "guia, ebook" },
    { id: 3, activa: true, palabras: "plan" },
  ];
  it("elige la campaña activa cuya palabra aparece, sin tildes ni mayúsculas", () => {
    expect(campanaParaComentario("Quiero la GUÍA porfa", campanas)?.id).toBe(2);
    expect(campanaParaComentario("plan!!", campanas)?.id).toBe(3);
    expect(campanaParaComentario("me encanta", campanas)).toBeNull();
    expect(campanaParaComentario("planeta", campanas)).toBeNull();
  });

  it("no deja repetir palabra entre campañas activas", () => {
    expect(palabrasRepetidas("GUÍA, otra", [{ palabras: "guia" }])).toEqual(["guia"]);
    expect(palabrasRepetidas("nueva", [{ palabras: "guia" }])).toEqual([]);
  });

  it("pone nombre y enlace; con datos pendientes no hay enlace", () => {
    expect(renderMensaje("Holaa{nombre}! Aquí 👉 {enlace} ok?", "María López", "https://x/d/abc", false)).toBe("Holaa María! Aquí 👉 https://x/d/abc ok?");
    expect(renderMensaje("Holaa{nombre}! Toma. Qué tal?", null, "https://x/d/abc", false)).toBe("Holaa! Toma. Qué tal?\n\nhttps://x/d/abc");
    expect(renderMensaje("Holaa{nombre}! A qué email?", "Ana", "https://x/d/abc", true)).toBe("Holaa Ana! A qué email?");
  });

  it("la propuesta de la IA lleva el enlace antes de la pregunta", () => {
    expect(ponerEnlace("Holaa{nombre}! Aquí la tienes. Ya vendes por Instagram?")).toBe("Holaa{nombre}! Aquí la tienes. 👉 {enlace}\n\nYa vendes por Instagram?");
  });

  it("los códigos del enlace son cortos y sin caracteres confusos", () => {
    const c = codigoEnlace();
    expect(c).toMatch(/^[A-Za-z2-9]{10}$/);
    expect(c).not.toMatch(/[01lIoO]/);
    expect(codigoEnlace()).not.toBe(c);
  });
});

describe("campañas de lead magnet: datos e IA", () => {
  it("sabe qué datos faltan", () => {
    expect(datosQueFaltan(["email", "telefono", "nombre"], { name: "@ana", email: "ana@", phone: "123" }, true)).toEqual(["email", "telefono", "nombre"]);
    expect(datosQueFaltan(["email", "telefono", "nombre"], { name: "Ana", email: "ana@mail.com", phone: "+34 600 000 000" }, false)).toEqual([]);
  });

  it("el bloque de la IA pide los datos, entrega con la herramienta y respeta el «después»", () => {
    const campana = { nombre: "la guía", descripcion: "para coaches", pedirDatos: ["email"], preguntaExtra: "a qué te dedicas", despues: "solo_entregar" };
    const b = bloqueParaIA({ campana, comentario: "GUIA", primerMensaje: "Hola! A qué email?", entregado: false, faltan: ["email"] });
    expect(b).toContain("# LEAD MAGNET");
    expect(b).toContain("email, a qué te dedicas");
    expect(b).toContain("entregar_lead_magnet");
    expect(b).toContain("NO propongas llamadas");
    const b2 = bloqueParaIA({ campana: { ...campana, despues: "setting" }, comentario: null, primerMensaje: "x", entregado: true, faltan: [] });
    expect(b2).toContain("YA se le entrego");
    expect(b2).toContain("propon la llamada");
  });

  it("sin límite de campañas por plan, con un tope técnico", () => {
    expect(LEAD_MAGNETS.maximoPorCuenta).toBe(50);
  });
});
