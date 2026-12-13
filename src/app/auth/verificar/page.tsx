import { FormVerificar } from "@/components/seguridad/FormVerificar";

export const metadata = { title: "Código de verificación" };

export default function VerificarPage() {
  return (
    <>
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight font-heading">Verificación en dos pasos</h1>
        <p className="text-sm text-muted-foreground">Escribe el código de 6 cifras de tu app de autenticación</p>
      </div>
      <FormVerificar />
    </>
  );
}
