import Link from "next/link";
import { DIAS_RESULTADOS, VISTAS_LLAMADA, type Resultados } from "@/lib/metricas-setting";
import { EmbudoObjetivo } from "./EmbudoObjetivo";
import { SettingsSinResultado } from "./SettingsSinResultado";
import { TIPOS_EMBUDO, diagnosticar, pct } from "@/lib/metricas-reglas";
import { EmbudoFinal } from "./EmbudoFinal";
import { EmbudoBienvenidas } from "./EmbudoBienvenidas";
import { GraficaDiaria } from "./GraficaDiaria";
import { Tarjetas } from "./Tarjetas";
import { TuNegocio } from "./TuNegocio";
import { GraficaBienvenidas } from "./GraficaBienvenidas";
import { Explicar } from "./Explicar";
import { num, porc } from "./formato";

const CANAL: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", messenger: "Facebook", whatsapp: "WhatsApp" };

function Pestana({ href, activa, children }: { href: string; activa: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      className={`rounded-full px-3 py-1 text-xs font-medium transition ${activa ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
    >
      {children}
    </Link>
  );
}

/** Panel de resultados del setter (dashboard). Los filtros van en la URL (?dias=&tipo=). */
export function PanelResultados({ r, base = "/", nombresVariantes }: { r: Resultados; base?: string; nombresVariantes: Record<string, string> }) {
  const url = (cambios: { dias?: number; tipo?: string; vista?: string }) => {
    const p = new URLSearchParams({ dias: String(cambios.dias ?? r.dias), tipo: cambios.tipo ?? r.tipo, vista: cambios.vista ?? r.llamadas.vista });
    return `${base}?${p.toString()}#resultados`;
  };
  return (
    <section id="resultados" className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm md:p-5 scroll-mt-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Resultados de tu setter</h2>
          <p className="text-sm text-muted-foreground">Cuántos entraron, respondieron, agendaron y pagaron. Comparado con los {r.dias} días anteriores.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DIAS_RESULTADOS.map((d) => (
            <Pestana key={d} href={url({ dias: d })} activa={r.dias === d}>{d} días</Pestana>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TIPOS_EMBUDO.map((t) => (
            <Pestana key={t.id} href={url({ tipo: t.id })} activa={r.tipo === t.id}>{t.nombre}</Pestana>
          ))}
        </div>
        <Explicar diagnostico={diagnosticar(r.actual, r.tipo)} />
      </div>

      <Tarjetas r={r} />
      <TuNegocio r={r} />
      <div className="rounded-xl border p-3">
        <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium">
              Embudo final{r.llamadas.vista === "setting" ? " · call setting" : r.llamadas.vista === "closing" ? " · closing" : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              {r.llamadas.vista === "setting"
                ? "Del primer mensaje a la venta, pasando por la llamada de call setting y el closer."
                : r.llamadas.vista === "closing"
                  ? "Del primer mensaje a la venta: la IA cualifica por chat y agenda directo con el closer."
                  : "Cuántos entraron y respondieron en el periodo, y cuántos llegaron a propuesta, agendaron y pagaron."}
            </p>
          </div>
          {r.llamadas.objetivo === "ambos" && (
            <div className="flex flex-wrap gap-1.5">
              {VISTAS_LLAMADA.map((v) => (
                <Pestana key={v.id} href={url({ vista: v.id })} activa={r.llamadas.vista === v.id}>{v.nombre}</Pestana>
              ))}
            </div>
          )}
        </div>
        {r.llamadas.vista === "todo" ? <EmbudoFinal e={r.actual} /> : <EmbudoObjetivo r={r} />}
        {r.llamadas.calendariosSinMarcar && (
          <Link href="/calendario" className="mt-2 block text-xs text-amber-700 underline dark:text-amber-400">
            Hay citas en calendarios sin marcar como call setting o closing: márcalos en Calendario para que cuenten aquí →
          </Link>
        )}
      </div>
      {r.llamadas.vista !== "closing" && <SettingsSinResultado lista={r.llamadas.sinResultado} />}

      {r.ventas.sinAsignar > 0 && (
        <Link href="/ventas" className="block rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Tienes {num(r.ventas.sinAsignar)} {r.ventas.sinAsignar === 1 ? "venta" : "ventas"} sin asignar a ningún contacto. Únelas para que cuenten aquí →
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border p-3">
          <p className="mb-2 text-sm font-medium">Día a día</p>
          <GraficaDiaria datos={r.porDia} />
        </div>
        <div className="rounded-xl border p-3">
          <p className="text-sm font-medium">Outbound · bienvenidas</p>
          <p className="mb-2 text-xs text-muted-foreground">A quién escribiste tú primero y hasta dónde llegó ({r.dias} días).</p>
          <EmbudoBienvenidas e={r.bienvenidas} />
          {r.bienvenidasPorDia.length > 0 && (
            <div className="mt-3 border-t pt-3">
              <p className="text-xs font-medium">Mensajes de bienvenida cada día</p>
              <p className="mb-1 text-[11px] text-muted-foreground">
                {num(r.bienvenidasPorDia.reduce((a, d) => a + d.enviadas, 0))} enviadas ·{" "}
                {num(r.bienvenidasPorDia.reduce((a, d) => a + d.respondidas, 0))} respondidas
              </p>
              <GraficaBienvenidas datos={r.bienvenidasPorDia} />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border p-3">
          <p className="mb-2 text-sm font-medium">Por red</p>
          {r.porCanal.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin datos.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="text-left font-normal">Red</th><th className="text-right font-normal">Entraron</th><th className="text-right font-normal">Agendaron</th><th className="text-right font-normal">Tasa</th></tr>
              </thead>
              <tbody>
                {r.porCanal.map((c) => (
                  <tr key={c.canal} className="border-t">
                    <td className="py-1.5">{CANAL[c.canal] ?? c.canal}</td>
                    <td className="text-right tabular-nums">{num(c.entraron)}</td>
                    <td className="text-right tabular-nums">{num(c.agendados)}</td>
                    <td className="text-right tabular-nums">{porc(pct(c.agendados, c.entraron))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="rounded-xl border p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium">Test A/B</p>
            <Link href="/cerebro#test-ab" className="text-xs text-primary underline">Configurar</Link>
          </div>
          {r.variantes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {Object.keys(nombresVariantes).length > 0
                ? `Test en marcha (${Object.values(nombresVariantes).join(", ")}). Los resultados salen aquí en cuanto entren conversaciones nuevas.`
                : "Prueba dos formas de hablar a la vez (por ejemplo, una bienvenida más corta) y quédate con la que más agenda."}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr><th className="text-left font-normal">Versión</th><th className="text-right font-normal">Respondieron</th><th className="text-right font-normal">Agendaron</th><th className="text-right font-normal">Tasa IA</th></tr>
              </thead>
              <tbody>
                {r.variantes.map((v) => (
                  <tr key={v.id} className="border-t">
                    <td className="py-1.5">{v.id === "base" ? "Base (tu cerebro)" : nombresVariantes[v.id] ?? "Variante borrada"}</td>
                    <td className="text-right tabular-nums">{num(v.respondieron)}</td>
                    <td className="text-right tabular-nums">{num(v.agendados)}</td>
                    <td className="text-right tabular-nums">{porc(pct(v.agendados, v.respondieron))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {r.variantes.length > 0 && r.variantes.some((v) => v.respondieron < 50) && (
            <p className="mt-2 text-[11px] text-muted-foreground">Con menos de 50 respuestas por versión aún no hay ganador claro.</p>
          )}
        </div>
      </div>
    </section>
  );
}
