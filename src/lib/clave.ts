/**
 * Reglas de contrasena (FR-004): minimo 12 caracteres, no puede contener el correo ni
 * ser una de las mas usadas. Se comprueba en el servidor; el formulario solo avisa antes.
 */
const COMUNES = [
  "123456789012",
  "contrasena123",
  "password1234",
  "qwertyuiop12",
  "000000000000",
  "111111111111",
  "abcdefghijkl",
];

export const LARGO_MINIMO_CLAVE = 12;

export function validarClave(clave: string, email?: string | null): string | null {
  if (clave.length < LARGO_MINIMO_CLAVE) {
    return `La contrasena necesita al menos ${LARGO_MINIMO_CLAVE} caracteres.`;
  }
  if (clave.length > 128) return "La contrasena es demasiado larga.";
  const baja = clave.toLowerCase();
  const usuario = email?.split("@")[0]?.toLowerCase();
  if (usuario && usuario.length >= 4 && baja.includes(usuario)) {
    return "La contrasena no puede contener tu correo.";
  }
  if (COMUNES.includes(baja) || /^(.)\1+$/.test(clave)) {
    return "Esa contrasena es demasiado facil de adivinar.";
  }
  return null;
}
