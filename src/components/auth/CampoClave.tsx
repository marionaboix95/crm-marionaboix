"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Campo de contrasena con boton de mostrar/ocultar.
 * Mantiene type="password" por defecto y el autoComplete que le pasen, para que el
 * gestor de contrasenas del sistema (llavero de iCloud con Face ID, Google, 1Password)
 * la ofrezca y la guarde.
 */
export function CampoClave(props: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  const { className, ...resto } = props;
  return (
    <div className="relative">
      <Input {...resto} type={visible ? "text" : "password"} className={`pr-10 ${className ?? ""}`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Ocultar contrasena" : "Mostrar contrasena"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
        tabIndex={-1}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
