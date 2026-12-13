import "server-only";

/**
 * Correos de la plataforma a sus clientes (avisos de cobro fallido y oferta de pago
 * trimestral). Salen por Resend con su API (una llamada HTTP, sin dependencias).
 *
 * Si faltan RESEND_API_KEY o CORREO_REMITENTE no se manda nada y no falla: los avisos siguen
 * llegando a la campana del CRM y al movil. Los correos de acceso (invitaciones, contrasena)
 * NO van por aqui: los manda el servidor de autenticacion (src/lib/auth-correo.ts).
 */

export function correoActivo(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.CORREO_REMITENTE?.trim());
}

const escapar = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** HTML sencillo con la marca (coral y azul noche), legible en el movil y sin imagenes. */
export function htmlCorreo(input: { titulo: string; parrafos: string[]; boton?: { texto: string; url: string } }): string {
  const ps = input.parrafos
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#141C33">${escapar(p)}</p>`)
    .join("");
  const boton = input.boton
    ? `<p style="margin:22px 0 8px"><a href="${escapar(input.boton.url)}" style="display:inline-block;background:#D23E1A;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px;font-size:15px">${escapar(input.boton.texto)}</a></p>`
    : "";
  return `<!doctype html><html lang="es"><body style="margin:0;background:#FFF6F1;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 18px;font-size:20px;font-weight:700;color:#141C33">setter<span style="color:#F2542D">via</span></p>
<div style="background:#ffffff;border-radius:14px;padding:24px 22px">
<h1 style="margin:0 0 14px;font-size:19px;line-height:1.3;color:#141C33">${escapar(input.titulo)}</h1>
${ps}${boton}
</div>
<p style="margin:16px 4px 0;font-size:12px;line-height:1.5;color:#6b7280">Te escribimos porque tienes un plan de Settervia. Si tienes dudas, responde a este correo.</p>
</div></body></html>`;
}

/** Manda un correo. Devuelve false (sin lanzar) si el correo no esta configurado o falla. */
export async function enviarCorreo(input: { para: string[]; asunto: string; html: string; texto: string }): Promise<boolean> {
  if (!correoActivo() || input.para.length === 0) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.CORREO_REMITENTE,
        to: input.para,
        subject: input.asunto,
        html: input.html,
        text: input.texto,
        ...(process.env.CORREO_RESPONDER_A ? { reply_to: process.env.CORREO_RESPONDER_A } : {}),
      }),
    });
    if (!r.ok) console.warn("[correo] Resend respondio", r.status);
    return r.ok;
  } catch (err) {
    console.warn("[correo] fallo:", err instanceof Error ? err.message : err);
    return false;
  }
}
