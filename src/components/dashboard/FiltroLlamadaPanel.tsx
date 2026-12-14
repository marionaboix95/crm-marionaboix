"use client";

import { usePathname, useRouter } from "next/navigation";
import { FiltroLlamadaSelector } from "@/components/pipeline/FiltroLlamada";
import type { FiltroLlamada } from "@/lib/llamada-etapa";

/** Filtro del panel por llamada: se guarda en la URL (?llamada=setting|closing). */
export function FiltroLlamadaPanel({ valor }: { valor: FiltroLlamada }) {
  const router = useRouter();
  const ruta = usePathname();
  return (
    <FiltroLlamadaSelector
      valor={valor}
      onChange={(v) => router.push(v === "todas" ? ruta : `${ruta}?llamada=${v}`)}
    />
  );
}
