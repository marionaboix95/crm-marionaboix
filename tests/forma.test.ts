import { describe, expect, it } from "vitest";
import { versionCortaValida, dejarUnaPregunta, limpiarSignos, necesitaAcortar, partirMensajes } from "../src/lib/agent/forma";

describe("forma de los mensajes de la IA", () => {
  it("quita los signos de apertura", () => {
    expect(limpiarSignos("¡Holaaa! ¿De dónde eres?")).toBe("Holaaa! De dónde eres?");
  });
  it("parte en mensajes separados por linea en blanco o |||", () => {
    expect(partirMensajes("Holaa 😊\n\nDe dónde eres?")).toEqual(["Holaa 😊", "De dónde eres?"]);
    expect(partirMensajes("Uno ||| Dos")).toEqual(["Uno", "Dos"]);
  });
  it("como mucho 3 mensajes: el resto se junta en el ultimo", () => {
    expect(partirMensajes("a\n\nb\n\nc\n\nd")).toEqual(["a", "b", "c\nd"]);
  });
  it("pide acortar si hay varias preguntas o un mensaje largo", () => {
    expect(necesitaAcortar("Qué tal? De dónde eres?")).toBe(true);
    expect(necesitaAcortar("x".repeat(300))).toBe(true);
    expect(necesitaAcortar("Holaa 😊\n\nDe dónde eres?")).toBe(false);
  });
  it("deja solo la ultima pregunta", () => {
    expect(dejarUnaPregunta("Te entiendo un montón.\n\nLlevas mucho tiempo? Y ya has mirado alguna opción?")).toBe("Te entiendo un montón.\n\nY ya has mirado alguna opción?");
    expect(dejarUnaPregunta("Holaa! De dónde eres?")).toBe("Holaa! De dónde eres?");
  });
  it("rechaza una version corta con la instruccion colada", () => {
    expect(versionCortaValida("Hola! Qué tal? De dónde eres?", "Y que sea una sola pregunta: de dónde eres?")).toBe(false);
    expect(versionCortaValida("Hola! Qué tal? De dónde eres?", "Holaa! De dónde eres?")).toBe(true);
  });
  it("si hay una pregunta para agendar, se queda esa", () => {
    expect(dejarUnaPregunta("Si te mando un enlace ahora, podrías agendarla en 2 minutos? Y me pasas tu teléfono?")).toBe(
      "Si te mando un enlace ahora, podrías agendarla en 2 minutos?"
    );
  });
});
