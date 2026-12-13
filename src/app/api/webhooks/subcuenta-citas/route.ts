import { POST as avisoApp } from "../ghl-app/route";

export const dynamic = "force-dynamic";

// Misma ruta que /api/webhooks/ghl-app con otro nombre: GoHighLevel no acepta
// direcciones que contengan «ghl» para las apps de marca blanca.
export const POST = avisoApp;
