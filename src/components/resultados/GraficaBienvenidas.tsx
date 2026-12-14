"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Mensajes de bienvenida: enviados y respondidos cada dia (por fecha de envio). */
export function GraficaBienvenidas({ datos }: { datos: Array<{ dia: string; enviadas: number; respondidas: number }> }) {
  if (!datos.length) return null;
  const filas = datos.map((d) => ({
    etiqueta: `${Number(d.dia.slice(8, 10))}/${Number(d.dia.slice(5, 7))}`,
    respondidas: d.respondidas,
    sinRespuesta: Math.max(0, d.enviadas - d.respondidas),
  }));
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={filas} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="respondidas" name="Respondidas" stackId="b" fill="#7c3aed" />
          <Bar dataKey="sinRespuesta" name="Sin respuesta" stackId="b" fill="#ddd6fe" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
