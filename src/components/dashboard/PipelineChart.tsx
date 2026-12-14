"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/constants";

interface StageData {
  name: string;
  count: number;
  value: number;
  color: string;
}

interface PipelineChartProps {
  data: StageData[];
}

/**
 * Barras horizontales: el nombre de cada etapa va a la izquierda y siempre se lee entero,
 * tenga el pipeline 3 etapas o 20. Crece hacia abajo con las etapas de cada cuenta.
 */
export function PipelineChart({ data }: PipelineChartProps) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((t, d) => t + d.count, 0);
  return (
    <Card className="surface-card">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base font-semibold tracking-tight font-heading">Pipeline de Ventas</CardTitle>
        <p className="text-xs text-muted-foreground">
          Contactos en cada etapa{total ? ` · ${total} en total` : ""}
        </p>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">No hay contactos en el pipeline</p>
        ) : (
          <ul className="space-y-2.5">
            {data.map((d, i) => (
              <li
                key={`${d.name}-${i}`}
                className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm"
                title={`${d.name}: ${d.count} · ${formatCurrency(d.value)}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                  <span className="truncate text-muted-foreground">{d.name}</span>
                </span>
                <span className="h-2.5 rounded-full bg-muted overflow-hidden">
                  <span
                    className="block h-full rounded-full transition-all"
                    style={{ width: `${d.count ? Math.max(4, (d.count / max) * 100) : 0}%`, background: d.color }}
                  />
                </span>
                <span className="tabular-nums font-semibold w-8 text-right">{d.count}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
