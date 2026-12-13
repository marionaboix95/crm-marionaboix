import { NextResponse } from "next/server";
import { listChannelAccounts } from "@/lib/channels/sync";
import { zernioConfig } from "@/lib/zernio/client";
import { whatsappProvider } from "@/lib/channels/provider";
import { requireMember } from "@/lib/api-auth";
import { estadoConectores } from "@/lib/channels/conectores";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireMember();
  if ("response" in auth) return auth.response;
  // Los conectores y las variables que faltan son cosa de la plataforma: solo los ven las
  // administradoras de Settervia, no los clientes.
  const tecnico = auth.member.esSuperadmin;
  const [accounts, conectores] = await Promise.all([
    listChannelAccounts(auth.member.tenantId),
    tecnico ? estadoConectores(auth.member.tenantId) : Promise.resolve([]),
  ]);
  const zernio = zernioConfig();
  return NextResponse.json({
    accounts,
    conectores,
    tecnico,
    config: {
      hasApiKey: zernio.hasApiKey,
      hasWebhookSecret: zernio.hasWebhookSecret,
      profileId: zernio.profileId,
      whatsappProvider: whatsappProvider(),
    },
  });
}
