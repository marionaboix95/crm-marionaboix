"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Laptop } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Dispositivo {
  id: string;
  nombre: string | null;
  creado: string;
  caduca: string;
  esEste: boolean;
}

const fecha = (d: string) => new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

/** Dispositivos donde no se vuelve a pedir el codigo (30 dias). Se pueden quitar. */
export function Dispositivos() {
  const [lista, setLista] = useState<Dispositivo[] | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/seguridad/dispositivos", { cache: "no-store" });
    if (r.ok) setLista((await r.json()).dispositivos);
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function quitar(cuerpo: { id?: string; todos?: boolean }) {
    const r = await fetch("/api/seguridad/dispositivos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    if (!r.ok) return toast.error("No se pudo quitar");
    toast.success(cuerpo.todos ? "Todos los dispositivos quitados" : "Dispositivo quitado");
    void cargar();
  }

  if (!lista || lista.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Laptop className="h-4 w-4" /> Dispositivos de confianza
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          En estos dispositivos no te volvemos a pedir el código durante 30 días. Si pierdes uno, quítalo de aquí.
        </p>
        <ul className="divide-y rounded-lg border">
          {lista.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {d.nombre || "Dispositivo"}
                  {d.esEste && <span className="ml-2 text-xs font-normal text-emerald-600">Este dispositivo</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  Desde el {fecha(d.creado)} · hasta el {fecha(d.caduca)}
                </p>
              </div>
              <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => quitar({ id: d.id })}>
                Quitar
              </Button>
            </li>
          ))}
        </ul>
        {lista.length > 1 && (
          <button type="button" onClick={() => quitar({ todos: true })} className="text-xs text-muted-foreground underline cursor-pointer">
            Quitar todos
          </button>
        )}
      </CardContent>
    </Card>
  );
}
