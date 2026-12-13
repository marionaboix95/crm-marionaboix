import "server-only";
import { listAccounts as listZernioAccounts, accountIdOf } from "@/lib/zernio/accounts";
import { resolveDefaultTenantId } from "@/lib/tenants";
import { listAccounts, upsertZernioAccount, type ChannelAccount } from "./accounts";
import { isChannel } from "./types";

/**
 * Sincroniza las cuentas conectadas en Zernio hacia `channel_accounts`.
 *
 * El webhook `account.connected` hace lo mismo de forma idempotente, pero no alcanza:
 * las cuentas conectadas antes de dar de alta el webhook nunca dispararon el evento.
 */
export async function syncAccountsFromZernio(tenantId: string): Promise<{
  ok: boolean;
  synced: number;
  skipped: number;
  error?: string;
}> {
  // Las cuentas de Zernio que todavia no son de nadie solo las adopta la cuenta original
  // (la instalacion de un solo cliente). Las demas cuentas del CRM conectan las suyas por
  // el flujo de conexion, que las registra a su nombre.
  const cuentaOriginal = await resolveDefaultTenantId();
  const yaRegistradas = new Map(
    (await listAccounts()).map((a) => [a.zernioAccountId, a.tenantId])
  );

  const result = await listZernioAccounts();
  if (!result.success) {
    return { ok: false, synced: 0, skipped: 0, error: result.error.message };
  }

  let synced = 0;
  let skipped = 0;

  for (const account of result.data.data ?? []) {
    // Zernio soporta 16 plataformas; el CRM modela tres. El resto se ignora en vez de
    // crear filas de canales que la UI no sabe renderizar.
    if (!isChannel(account.platform)) {
      skipped++;
      continue;
    }
    const id = accountIdOf(account);
    if (!id) {
      skipped++;
      continue;
    }
    const duena = yaRegistradas.get(id);
    if (duena ? duena !== tenantId : tenantId !== cuentaOriginal) {
      skipped++;
      continue;
    }

    await upsertZernioAccount({
      tenantId,
      platform: account.platform,
      zernioAccountId: id,
      zernioProfileId: account.profileId ?? null,
      username: account.username ?? null,
      displayName: account.displayName ?? account.name ?? null,
      status: account.status ?? "active",
    });
    synced++;
  }

  return { ok: true, synced, skipped };
}

export async function listChannelAccounts(tenantId: string): Promise<ChannelAccount[]> {
  return listAccounts(tenantId);
}
