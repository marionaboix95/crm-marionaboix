/** Contrasena temporal aleatoria (en el navegador; nunca sale de aqui salvo al guardarla). */
export function generarClave(largo = 16): string {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const simbolos = "!@#$%*?";
  const azar = new Uint32Array(largo);
  crypto.getRandomValues(azar);
  let clave = "";
  for (let i = 0; i < largo; i++) {
    const juego = i % 5 === 4 ? simbolos : letras;
    clave += juego[azar[i] % juego.length];
  }
  return clave;
}
