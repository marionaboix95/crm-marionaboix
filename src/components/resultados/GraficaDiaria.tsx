"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Conversaciones nuevas, respondidas y agendas por dia. */
export function GraficaDiaria({ datos }: { datos: Array<{ dia: string; entraron: number; respondieron: number; agendados: number }> }) {
  if (!datos.length) return <p className="text-sm text-muted-foreground">Sin conversaciones en este periodo.</p>;
  const filas = datos.map((d) => ({ ...d, etiqueta: `${Number(d.dia.slice(8, 10))}/${Number(d.dia.slice(5, 7))}` }));
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={filas} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="entraron" name="Entraron" fill="#94a3b8" radius={[4, 4, 0, 0]} />
          <Bar dataKey="respondieron" name="Respondieron" fill="#059669" radius={[4, 4, 0, 0]} />
          <Line type="monotone" dataKey="agendados" name="Agendaron" stroke="var(--primary)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
