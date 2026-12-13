"use client";

import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { esVistaAdmin } from "@/lib/vista";
import { SidebarBrand, SidebarNav, SidebarFooter } from "./Sidebar";

export function MobileNav() {
  const admin = esVistaAdmin(usePathname());
  return (
    // El panel ocupa la pantalla entera (inset-y-0), asi que la marca quedaba tapada
    // por el reloj y la bateria en la PWA, y el usuario del pie por la barra de gestos.
    <div
      className={cn(
        "flex flex-col h-full bg-sidebar text-sidebar-foreground pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
        admin && "vista-admin"
      )}
    >
      <SidebarBrand />
      <SidebarNav className="flex-1" />
      <SidebarFooter />
    </div>
  );
}
