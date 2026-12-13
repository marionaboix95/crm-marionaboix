import { FormNuevoDispositivo } from "@/components/seguridad/FormNuevoDispositivo";

export const metadata = { title: "Dispositivo nuevo" };

export default function NuevoDispositivoPage() {
  return (
    <>
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight font-heading">Dispositivo nuevo</h1>
        <p className="text-sm text-muted-foreground">Por seguridad, confirma que eres tú con el código que te mandamos por correo.</p>
      </div>
      <FormNuevoDispositivo />
    </>
  );
}
