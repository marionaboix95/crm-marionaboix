/**
 * CSV para exportar datos del CRM.
 *
 * Los nombres y notas de un contacto los escribe a veces el propio lead (nombre de
 * Instagram o Facebook, formulario publico). Si una celda empieza por = + - @ o por
 * tabulador / retorno, Excel y Google Sheets la ejecutan como formula al abrir el
 * archivo (inyeccion de formulas). Por eso se le antepone un apostrofo: se ve el
 * texto tal cual y no se ejecuta nada.
 */
const INICIO_FORMULA = /^[=+\-@\t\r]/;
// Telefonos y numeros ("+34 600 000 000", "-5"): sin letras no hay formula peligrosa.
const SOLO_NUMERO = /^[+-]?[\d\s().-]+$/;

export function escapeCSV(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (INICIO_FORMULA.test(str) && !SOLO_NUMERO.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCSV(headers: string[], rows: string[][]): string {
  const headerLine = headers.map(escapeCSV).join(",");
  const dataLines = rows.map((row) => row.map(escapeCSV).join(","));
  return [headerLine, ...dataLines].join("\n");
}
