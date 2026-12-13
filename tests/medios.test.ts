import { describe, expect, it } from "vitest";
import { adjuntoDe, formatoAudio, medioPendiente, textoTranscrito } from "../src/lib/agent/medios-texto";

describe("notas de voz e imagenes", () => {
  it("detecta audios e imagenes sin transcribir, y no repite los que fallaron", () => {
    expect(medioPendiente("audio", "[audio]")).toBe("audio");
    expect(medioPendiente("image", "[imagen] (+1)")).toBe("imagen");
    expect(medioPendiente("audio", "[audio] (no se pudo transcribir)")).toBeNull();
    expect(medioPendiente("text", "hola")).toBeNull();
    expect(medioPendiente("audio", "🎤 Nota de voz: «hola»")).toBeNull();
  });
  it("saca la URL del adjunto solo si es https", () => {
    expect(adjuntoDe({ message: { attachments: [{ url: "https://cdn.x/a.mp4", mimeType: "audio/mp4" }] } })).toEqual({ url: "https://cdn.x/a.mp4", mime: "audio/mp4" });
    expect(adjuntoDe({ message: { attachments: [{ url: "http://x" }] } })).toBeNull();
    expect(adjuntoDe(null)).toBeNull();
  });
  it("elige el formato de audio", () => {
    expect(formatoAudio("audio/mpeg", "x")).toBe("mp3");
    expect(formatoAudio("audio/mp4", "https://x/a.mp4?y=1")).toBe("m4a");
    expect(formatoAudio(null, "https://x/a.ogg")).toBe("ogg");
  });
  it("guarda el texto de forma legible en el chat", () => {
    expect(textoTranscrito("audio", " hola  que tal ")).toBe("🎤 Nota de voz: «hola que tal»");
    expect(textoTranscrito("imagen", "Una captura de un precio")).toBe("🖼️ Imagen: Una captura de un precio");
  });
});
