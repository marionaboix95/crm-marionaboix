import { Suspense } from "react";
import { FormBienvenida } from "@/components/auth/FormBienvenida";

export const metadata = { title: "Crea tu cuenta" };

export default function BienvenidaPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground text-center">Cargando...</p>}>
      <FormBienvenida />
    </Suspense>
  );
}
