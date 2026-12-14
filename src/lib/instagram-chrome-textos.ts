/** Partes puras de Instagram desde Chrome (sin base): nombres, textos, limites y horario. */

const DIA = 24 * 60 * 60 * 1000;

/** Nombre real para los mensajes; null si parece un usuario (raro) o no hay. */
export function nombreUsable(nombre: string | null | undefined): string | null {
  const primero = (nombre ?? "").trim().split(/\s+/)[0] ?? "";
  if (!primero || primero.length < 2 || /[\d_@.]/.test(primero)) return null;
  if (!/^[\p{L}'-]+$/u.test(primero)) return null;
  return primero.charAt(0).toUpperCase() + primero.slice(1).toLowerCase();
}

/** Pone el nombre; sin nombre, quita el hueco sin dejar el texto raro. */
export function conNombre(texto: string, nombre: string | null): string {
  if (nombre) return texto.replaceAll("[nombre]", nombre);
  if (texto.trim() === "[nombre]?") return "Hola?";
  return texto
    .replace(/\s*\[nombre\]\s*([,!?])/g, "$1")
    .replace(/\s*\[nombre\]/g, "")
    .replace(/^(Hey),/, "Hey!")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** "Juan" -> "Juaaan", "Celia" -> "Celiaa": como saluda Mariona. */
export function nombreAlargado(nombre: string): string {
  const m = nombre.match(/^(.*?)([aeiouáéíóú])([^aeiouáéíóú]*)$/i);
  if (!m) return nombre;
  const [, antes, vocal, despues] = m;
  return despues ? `${antes}${vocal}${vocal}${vocal}${despues}` : `${antes}${vocal}${vocal}`;
}

export function textoApertura(nombre: string | null, semilla = Math.random()): string {
  const pregunta =
    "Que tal? Acabo de ver que me has empezado a seguir hace poquitoo. Es porque viste algún video mío hablando de como generar ingresos online? O que te llamó la atención de mi perfil para seguirme? 🥰";
  if (!nombre) return `Buenass!\n${pregunta}\nPor cierto como te llamas?`;
  const saludos = [`Hola ${nombreAlargado(nombre)}`, `Holaa ${nombreAlargado(nombre)}`, `Buenass ${nombre}!`];
  return `${saludos[Math.floor(semilla * saludos.length) % saludos.length]}\n${pregunta}`;
}

/** Aperturas al dia: 10 la 1.ª semana, 20 la 2.ª y despues 30. */
export function limiteAperturas(inicio: Date, ahora = new Date()): number {
  const semanas = Math.floor((ahora.getTime() - inicio.getTime()) / (7 * DIA));
  return semanas <= 0 ? 10 : semanas === 1 ? 20 : 30;
}

/** Hora de Espana (la tarea solo envia de 9:00 a 22:00). */
export function horaEspana(ahora = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(ahora)
  );
}

export function inicioDiaEspana(ahora = new Date()): Date {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
  // Medianoche de Madrid aproximada a la hora UTC equivalente (margen de 1-2 h, suficiente para contar el dia).
  const offset = new Date(ahora.toLocaleString("en-US", { timeZone: "Europe/Madrid" })).getTime() - new Date(ahora.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(new Date(`${f}T00:00:00Z`).getTime() - offset);
}

