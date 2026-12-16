import { redirect } from "next/navigation";
import { db } from "@/db";
import { contacts, deals, activities, pipelineStages, conversations, citas } from "@/db/schema";
import { and, eq, asc, desc, gte, ne } from "drizzle-orm";
import { getCurrentMember, ownerFilter } from "@/lib/team";
import { estadoInicio, leerFlags } from "@/lib/onboarding";
import { serieContactos } from "@/lib/reportes";
import { KPICards } from "@/components/dashboard/KPICards";
import { PipelineChart } from "@/components/dashboard/PipelineChart";
import { RecentActivity } from "@/components/dashboard/RecentActivity";
import { NotificationBanner } from "@/components/dashboard/NotificationBanner";
import { PageHeader } from "@/components/layout/PageHeader";
import { InformeSemanal } from "@/components/dashboard/InformeSemanal";
import { informeSemanal } from "@/lib/informe";
import type { DashboardStats } from "@/types";
import { veLasDosLlamadas } from "@/lib/limites";
import { filtroLlamadaDe, llamadaDe, etapaEnFiltro } from "@/lib/llamada-etapa";
import { FiltroLlamadaPanel } from "@/components/dashboard/FiltroLlamadaPanel";
import { PanelResultados } from "@/components/resultados/PanelResultados";
import { calcularResultados, DIAS_RESULTADOS, VISTAS_LLAMADA, type DiasResultados, type VistaLlamada } from "@/lib/metricas-setting";
import { TIPOS_EMBUDO, type TipoEmbudo } from "@/lib/metricas-reglas";
import { listarVariantes } from "@/lib/variantes";

export const dynamic = "force-dynamic";

function fechasDashboard() {
  const ahora = new Date();
  return {
    hace7: new Date(ahora.getTime() - 7 * 24 * 3600 * 1000),
    inicioMes: new Date(ahora.getFullYear(), ahora.getMonth(), 1),
  };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ llamada?: string; dias?: string; tipo?: string; vista?: string }>;
}) {
  const member = await getCurrentMember();
  if (!member) redirect("/sin-acceso");
  // Cuenta nueva: primero la guia de inicio, hasta que el setter este activo.
  if (!(await leerFlags(member.tenantId)).completada && !(await estadoInicio(member.tenantId)).completada) {
    redirect("/inicio");
  }

  // Un asesor ve solo sus contactos y lo que cuelga de ellos; el admin ve todo.
  const soloMios = ownerFilter(member);

  // Todo lo que necesita el panel se pide a la vez: una consulta detras de otra
  // sumaba el viaje a la base de cada una y el panel tardaba en abrir.
  const sp = await searchParams;
  const diasRes = (DIAS_RESULTADOS as readonly number[]).includes(Number(sp.dias)) ? (Number(sp.dias) as DiasResultados) : 30;
  const tipoRes: TipoEmbudo = TIPOS_EMBUDO.some((t) => t.id === sp.tipo) ? (sp.tipo as TipoEmbudo) : "todos";
  const vistaRes: VistaLlamada = VISTAS_LLAMADA.some((v) => v.id === sp.vista) ? (sp.vista as VistaLlamada) : "todo";
  const { hace7, inicioMes } = fechasDashboard();

  const [
    todosContactos,
    dosLlamadas,
    todosDeals,
    stages,
    activas,
    todasCitas,
    contactos7d,
    recentActivities,
    informe,
    resultados,
    variantes,
  ] = await Promise.all([
    db.select().from(contacts).where(soloMios),
    veLasDosLlamadas(member.tenantId, member.esSuperadmin),
    db
      .select({
        id: deals.id,
        value: deals.value,
        stageId: deals.stageId,
        contactId: deals.contactId,
      })
      .from(deals)
      .innerJoin(contacts, eq(deals.contactId, contacts.id))
      .where(soloMios),
    db
      .select()
      .from(pipelineStages)
      .where(eq(pipelineStages.tenantId, member.tenantId))
      .orderBy(asc(pipelineStages.order)),
    db
      .select({ contactId: conversations.contactId })
      .from(conversations)
      .where(and(eq(conversations.tenantId, member.tenantId), gte(conversations.lastInboundAt, hace7))),
    db
      .select({ contactId: citas.contactId, inicio: citas.inicio })
      .from(citas)
      .where(and(eq(citas.tenantId, member.tenantId), ne(citas.estado, "cancelada"))),
    serieContactos(member, 7),
    db
      .select({
        id: activities.id,
        type: activities.type,
        description: activities.description,
        contactName: contacts.name,
        createdAt: activities.createdAt,
      })
      .from(activities)
      .innerJoin(contacts, eq(activities.contactId, contacts.id))
      .where(soloMios)
      .orderBy(desc(activities.createdAt))
      .limit(5),
    informeSemanal(member.tenantId),
    calcularResultados(member, diasRes, tipoRes, vistaRes),
    listarVariantes(member.tenantId),
  ]);
  const filtro = dosLlamadas ? filtroLlamadaDe(sp.llamada) : "todas";

  // Camino de cada contacto (planes con las dos llamadas): sale de la etapa en la que esta
  // su operacion. Si alguna esta en una etapa de closing, va a closing.
  const llamadaDeEtapa = new Map(stages.map((st) => [st.id, llamadaDe(st.llamada)]));
  const caminoDe = new Map<string, "setting" | "closing">();
  for (const d of todosDeals) {
    const l = llamadaDeEtapa.get(d.stageId);
    if (!d.contactId || !l || l === "ambas") continue;
    if (l === "closing" || !caminoDe.has(d.contactId)) caminoDe.set(d.contactId, l);
  }
  const allContacts = filtro === "todas" ? todosContactos : todosContactos.filter((c) => caminoDe.get(c.id) === filtro);
  const allDeals = todosDeals.filter((d) => etapaEnFiltro(llamadaDeEtapa.get(d.stageId), filtro));

  // Metricas de setting (no de ventas): lo que importa a quien usa Settervia es cuanta
  // gente esta hablando con su setter y cuantas llamadas salen de ahi.
  const misContactos = new Set(allContacts.map((c) => c.id));
  const citasMias = todasCitas.filter((c) => c.contactId && misContactos.has(c.contactId));
  const conCita = new Set(citasMias.map((c) => c.contactId));

  const stats: DashboardStats = {
    totalContacts: allContacts.length,
    conversacionesActivas: activas.filter((a) => a.contactId && misContactos.has(a.contactId)).length,
    agendasMes: citasMias.filter((c) => c.inicio >= inicioMes).length,
    tasaAgenda: allContacts.length > 0 ? Math.round((conCita.size / allContacts.length) * 100) : 0,
  };
  if (dosLlamadas && filtro === "todas") {
    const delMes = citasMias.filter((c) => c.inicio >= inicioMes);
    stats.agendasPorLlamada = {
      setting: delMes.filter((c) => c.contactId && caminoDe.get(c.contactId) === "setting").length,
      closing: delMes.filter((c) => c.contactId && caminoDe.get(c.contactId) === "closing").length,
    };
  }

  const pipelineData = stages
    .filter((s) => !s.isLost && etapaEnFiltro(s.llamada, filtro))
    .map((stage) => ({
      name: stage.name,
      count: allDeals.filter((d) => d.stageId === stage.id).length,
      value: allDeals
        .filter((d) => d.stageId === stage.id)
        .reduce((sum, d) => sum + d.value, 0),
      color: stage.color,
    }));

  const isFirstRun = allContacts.length === 0 && allDeals.length === 0;

  const nombresVariantes = Object.fromEntries(variantes.map((v) => [v.id, v.nombre]));

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Cómo va tu setting: conversaciones, agendas y tu pipeline"
      />
      {dosLlamadas && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <FiltroLlamadaPanel valor={filtro} />
          {filtro !== "todas" && (
            <span className="text-xs text-muted-foreground">
              Contactos cuya operación está en una etapa de {filtro === "closing" ? "closing" : "call setting"}.
            </span>
          )}
        </div>
      )}

      <div className="space-y-5">
      {isFirstRun && (
        <div className="rounded-2xl border border-primary/15 bg-primary/5 p-6">
          <h2 className="text-lg font-semibold tracking-tight font-heading mb-2">Todo listo para empezar</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Todavía no hay contactos. En cuanto alguien te escriba por Instagram o Facebook, aparecerá aquí.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="p-3.5 rounded-xl bg-card border border-border/60">
              <p className="font-medium">1. Conecta Instagram y Facebook</p>
              <p className="text-xs text-muted-foreground mt-1">Configuración → Canales</p>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border/60">
              <p className="font-medium">2. Prueba tu setter</p>
              <p className="text-xs text-muted-foreground mt-1">En el Simulador, como si fueras un lead</p>
            </div>
            <div className="p-3.5 rounded-xl bg-card border border-border/60">
              <p className="font-medium">3. Crea una palabra clave</p>
              <p className="text-xs text-muted-foreground mt-1">Quien la comente en tus reels recibe un mensaje privado</p>
            </div>
          </div>
        </div>
      )}

      <NotificationBanner />

      <PanelResultados r={resultados} nombresVariantes={nombresVariantes} />
      <div className="mb-6">
        <InformeSemanal informe={informe} />
      </div>
      {dosLlamadas && <KPICards stats={stats} contactos={contactos7d} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <PipelineChart data={pipelineData} />
        </div>
        <div>
          <RecentActivity
            activities={
              recentActivities as Array<{
                id: string;
                type: string;
                description: string;
                contactName: string | null;
                createdAt: number | Date;
              }>
            }
          />
        </div>
      </div>
      </div>
    </div>
  );
}
