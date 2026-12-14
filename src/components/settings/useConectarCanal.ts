"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CHANNEL_LABELS, CHANNELS, type Channel } from "@/lib/channels/types";

/**
 * Abre la ventana de Instagram/Facebook (OAuth de Zernio) desde cualquier pagina, sin
 * pasar por Configuracion. La ventana se abre de forma sincronica con el click (si no,
 * el navegador la bloquea) y avisa por postMessage al terminar.
 */
export function useConectarCanal(alTerminar: () => void) {
  const [conectando, setConectando] = useState<Channel | null>(null);
  const popupRef = useRef<Window | null>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const d = event.data as { source?: string; ok?: boolean; platform?: string; error?: string } | null;
      if (d?.source !== "zernio-connect") return;
      setConectando(null);
      popupRef.current = null;
      if (d.ok) {
        const nombre = CHANNELS.includes(d.platform as Channel) ? CHANNEL_LABELS[d.platform as Channel] : "La cuenta";
        toast.success(`${nombre} conectado`);
      } else {
        toast.error(d.error ?? "No se pudo conectar la cuenta");
      }
      alTerminar();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [alTerminar]);

  // Si se cierra la ventana a mano no llega ningun mensaje.
  useEffect(() => {
    if (!conectando) return;
    const t = setInterval(() => {
      if (popupRef.current?.closed) {
        clearInterval(t);
        popupRef.current = null;
        setConectando(null);
        alTerminar();
      }
    }, 800);
    return () => clearInterval(t);
  }, [conectando, alTerminar]);

  const conectar = useCallback(async (canal: Channel) => {
    const popup = window.open("about:blank", "zernio-connect", "width=620,height=780,menubar=no,toolbar=no");
    if (!popup) {
      toast.error("El navegador ha bloqueado la ventana", {
        description: "Permite las ventanas emergentes para esta web y vuelve a intentarlo.",
      });
      return;
    }
    popupRef.current = popup;
    setConectando(canal);
    try {
      const res = await fetch(`/api/channels/connect?platform=${canal}`);
      const json = await res.json();
      if (!res.ok || !json.authUrl) throw new Error(json.error ?? "No se pudo empezar la conexión");
      popup.location.href = json.authUrl;
    } catch (err) {
      popup.close();
      popupRef.current = null;
      setConectando(null);
      toast.error(err instanceof Error ? err.message : "Error al conectar");
    }
  }, []);

  return { conectar, conectando };
}
