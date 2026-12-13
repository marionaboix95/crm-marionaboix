"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { aplicarTema, guardarTema, leerTema, type Tema } from "@/lib/tema";

const SIGUIENTE: Record<Tema, Tema> = { claro: "oscuro", oscuro: "sistema", sistema: "claro" };
const NOMBRE: Record<Tema, string> = { claro: "Modo claro", oscuro: "Modo oscuro", sistema: "Como el sistema" };

/** Boton de la barra superior: claro -> oscuro -> como el sistema. */
export function SelectorTema() {
  const [tema, setTema] = useState<Tema>("claro");

  useEffect(() => {
    const t = leerTema();
    setTema(t);
    if (t !== "sistema") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const cambio = () => aplicarTema("sistema");
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, [tema]);

  const Icono = tema === "oscuro" ? Moon : tema === "sistema" ? Monitor : Sun;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="h-8 w-8 cursor-pointer"
      title={`${NOMBRE[tema]} (pulsa para cambiar)`}
      aria-label={`${NOMBRE[tema]}. Cambiar tema`}
      onClick={() => {
        const nuevo = SIGUIENTE[tema];
        guardarTema(nuevo);
        setTema(nuevo);
      }}
    >
      <Icono className="h-4 w-4" />
    </Button>
  );
}
