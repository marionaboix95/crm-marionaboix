import { AuthForm } from "@/components/auth/AuthForm";
import { proveedoresExternos, NOMBRE_PROVEEDOR } from "@/lib/auth-proveedores";

export const metadata = {
  title: "Iniciar sesión",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; creada?: string }>;
}) {
  const { error, creada } = await searchParams;
  const externos = await proveedoresExternos();
  const proveedores = externos.map((id) => ({ id, nombre: NOMBRE_PROVEEDOR[id] }));

  return (
    <>
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight font-heading">
          Bienvenido de vuelta
        </h1>
        <p className="text-sm text-muted-foreground">
          Inicia sesión para gestionar tu pipeline
        </p>
      </div>
      {creada && (
        <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 text-center">
          Tu cuenta está creada. Entra con tu correo y la contraseña que acabas de elegir.
        </p>
      )}
      <AuthForm mode="login" proveedores={proveedores} errorInicial={error ?? null} />
    </>
  );
}
