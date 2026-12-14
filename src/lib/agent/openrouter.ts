import OpenAI from "openai";
import { getConfig, marca } from "@/lib/config";

const DEFAULT_MODEL = "google/gemini-2.5-flash";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

let client: OpenAI | null = null;

/**
 * Cliente OpenAI-compatible apuntando a OpenRouter.
 * OpenRouter normaliza tool calling y response_format al formato OpenAI,
 * asi que el resto del codigo del agente no cambia.
 */
export function getOpenRouterClient(): OpenAI {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY no configurada");
  }
  if (!client) {
    client = new OpenAI({
      apiKey,
      baseURL: OPENROUTER_BASE_URL,
      defaultHeaders: {
        // OpenRouter usa estos headers para ranking en su leaderboard (opcional)
        "HTTP-Referer": process.env.APP_BASE_URL || "http://localhost:3000",
        "X-Title": marca().nombre,
      },
    });
  }
  return client;
}

/** AGENT_MODEL (entorno) -> config.agente.modelo -> default del nucleo. */
export function getAgentModel(): string {
  return process.env.AGENT_MODEL || getConfig().agente.modelo || DEFAULT_MODEL;
}

export function hasOpenRouterKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

/** Reintenta cuando el proveedor dice «demasiadas peticiones» (429) o falla un momento (5xx). */
export async function conReintento<T>(fn: () => Promise<T>, intentos = 3): Promise<T> {
  let ultimo: unknown;
  for (let i = 0; i < intentos; i++) {
    try {
      return await fn();
    } catch (err) {
      ultimo = err;
      const estado = (err as { status?: number }).status;
      if (estado !== 429 && !(estado && estado >= 500)) throw err;
      await new Promise((r) => setTimeout(r, 2000 * (i + 1) + Math.random() * 1000));
    }
  }
  throw ultimo;
}

/** Modelo que usa la IA de la cuenta (el de su canal de Instagram, o el general). */
export async function modeloDeCuenta(tenantId: string): Promise<string> {
  try {
    const { getAgentConfig } = await import("./config");
    return (await getAgentConfig(tenantId, "instagram")).model || getAgentModel();
  } catch {
    return getAgentModel();
  }
}
