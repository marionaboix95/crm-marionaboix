/**
 * Lectura de avisos de venta (sin dependencias: se prueba en tests/).
 *
 * Cada cuenta pega SU URL de avisos en Hotmart, en Stripe, en un workflow de GoHighLevel o
 * en cualquier herramienta que mande un webhook. De cada aviso sacamos lo minimo para
 * reconocer al comprador (correo, telefono, codigo sv_ del enlace) y el importe.
 */
import { buscarRef } from "@/lib/seguimiento-reglas";

export type FuenteVenta = "hotmart" | "stripe" | "ghl" | "webhook";
export const FUENTES_VENTA: FuenteVenta[] = ["hotmart", "stripe", "ghl", "webhook"];

export function esFuenteVenta(v: unknown): v is FuenteVenta {
  return typeof v === "string" && (FUENTES_VENTA as string[]).includes(v);
}

export interface VentaLeida {
  externalId: string;
  /** Centimos. */
  importe: number;
  moneda: string;
  producto: string;
  email: string;
  telefono: string;
  nombre: string;
  estado: "pagada" | "reembolsada";
  fecha: Date;
  /** Codigo sv_ si viaja en el aviso (parametros del checkout, metadatos...). */
  ref: string;
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (esObj(v) ? v : {});
const txt = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

function primero(o: Obj, claves: string[]): string {
  for (const k of claves) {
    const v = txt(o[k]);
    if (v) return v;
  }
  return "";
}

/** "97", "97.5", "97,50", "1.497,00", 97 -> centimos. Importe en unidades (euros). */
export function aCentimos(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) : 0;
  let s = txt(v).replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  // "1.497,00" (coma decimal) o "1,497.00" (punto decimal): el ultimo separador manda.
  const coma = s.lastIndexOf(",");
  const punto = s.lastIndexOf(".");
  if (coma >= 0 && punto >= 0) {
    if (coma > punto) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else {
    // Un solo tipo de separador: con exactamente 3 cifras detras es de miles ("1.497", "1,497").
    const sep = coma >= 0 ? "," : punto >= 0 ? "." : "";
    if (sep) {
      const grupos = s.split(sep);
      const miles = grupos.length > 1 && grupos.slice(1).every((g) => g.length === 3);
      s = miles ? grupos.join("") : s.replace(sep, ".");
    }
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

const fechaDe = (v: unknown): Date => {
  if (typeof v === "number") return new Date(v > 1e12 ? v : v * 1000);
  const d = new Date(txt(v));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const moneda = (v: unknown) => (txt(v) || "EUR").toUpperCase().slice(0, 3);
const limpio = (s: string, n: number) => s.slice(0, n);

// ---------------------------------------------------------------------------
// Hotmart (Webhook 2.0)
// ---------------------------------------------------------------------------

const HOTMART_PAGADA = new Set(["PURCHASE_APPROVED", "PURCHASE_COMPLETE"]);
const HOTMART_DEVUELTA = new Set(["PURCHASE_REFUNDED", "PURCHASE_CHARGEBACK", "PURCHASE_PROTEST"]);

export function leerVentaHotmart(cuerpo: unknown): VentaLeida | null {
  if (!esObj(cuerpo)) return null;
  const evento = txt(cuerpo.event).toUpperCase();
  const pagada = HOTMART_PAGADA.has(evento);
  if (!pagada && !HOTMART_DEVUELTA.has(evento)) return null;
  const data = obj(cuerpo.data);
  const compra = obj(data.purchase);
  const comprador = obj(data.buyer);
  const precio = obj(compra.price);
  const externalId = txt(compra.transaction);
  if (!externalId) return null;
  return {
    externalId,
    importe: aCentimos(precio.value),
    moneda: moneda(precio.currency_value),
    producto: limpio(txt(obj(data.product).name), 200),
    email: limpio(txt(comprador.email).toLowerCase(), 160),
    telefono: limpio(primero(comprador, ["checkout_phone", "phone"]), 40),
    nombre: limpio(txt(comprador.name), 120),
    estado: pagada ? "pagada" : "reembolsada",
    fecha: fechaDe(compra.approved_date ?? cuerpo.creation_date),
    ref: buscarRef(compra.origin) || buscarRef(cuerpo),
  };
}

// ---------------------------------------------------------------------------
// Stripe (la cuenta de Stripe DEL CLIENTE, no la de Settervia)
// ---------------------------------------------------------------------------

/** Monedas de Stripe sin decimales: el importe ya viene en unidades. */
const SIN_DECIMALES = new Set(["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"]);
const centimosStripe = (v: unknown, cur: string) => {
  const n = typeof v === "number" ? v : Number(txt(v));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return SIN_DECIMALES.has(cur) ? n * 100 : Math.round(n);
};

export function leerVentaStripe(cuerpo: unknown): VentaLeida | null {
  if (!esObj(cuerpo)) return null;
  const tipo = txt(cuerpo.type);
  const o = obj(obj(cuerpo.data).object);
  const cur = moneda(o.currency);
  const fecha = fechaDe(o.created ?? cuerpo.created);

  // Pago unico por Checkout o Payment Link. Las suscripciones se cuentan por factura
  // (invoice.paid), asi el primer cobro no sale dos veces.
  if (tipo === "checkout.session.completed") {
    if (txt(o.mode) === "subscription" || txt(o.payment_status) !== "paid") return null;
    const cliente = obj(o.customer_details);
    return {
      externalId: txt(o.payment_intent) || txt(o.id),
      importe: centimosStripe(o.amount_total, cur),
      moneda: cur,
      producto: limpio(txt(obj(o.metadata).producto), 200),
      email: limpio(txt(cliente.email).toLowerCase(), 160),
      telefono: limpio(txt(cliente.phone), 40),
      nombre: limpio(txt(cliente.name), 120),
      estado: "pagada",
      fecha,
      ref: buscarRef(o.client_reference_id) || buscarRef(o.metadata),
    };
  }
  if (tipo === "invoice.paid" || tipo === "invoice.payment_succeeded") {
    const pagado = centimosStripe(o.amount_paid, cur);
    if (!pagado) return null;
    const linea = obj(Array.isArray(obj(o.lines).data) ? (obj(o.lines).data as unknown[])[0] : null);
    return {
      externalId: txt(o.id),
      importe: pagado,
      moneda: cur,
      producto: limpio(txt(linea.description), 200),
      email: limpio(txt(o.customer_email).toLowerCase(), 160),
      telefono: limpio(txt(o.customer_phone), 40),
      nombre: limpio(txt(o.customer_name), 120),
      estado: "pagada",
      fecha,
      ref: buscarRef(o.metadata) || buscarRef(obj(o.subscription_details).metadata),
    };
  }
  if (tipo === "charge.refunded") {
    const fact = obj(o.billing_details);
    const id = txt(o.invoice) || txt(o.payment_intent);
    if (!id) return null;
    return {
      externalId: id,
      importe: centimosStripe(o.amount, cur),
      moneda: cur,
      producto: "",
      email: limpio((txt(fact.email) || txt(o.receipt_email)).toLowerCase(), 160),
      telefono: limpio(txt(fact.phone), 40),
      nombre: limpio(txt(fact.name), 120),
      estado: "reembolsada",
      fecha,
      ref: buscarRef(o.metadata),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// GoHighLevel (accion «Webhook» de un workflow: pago recibido, pedido u oportunidad ganada)
// ---------------------------------------------------------------------------

export function leerVentaGhl(cuerpo: unknown): VentaLeida | null {
  if (!esObj(cuerpo)) return null;
  const contacto = esObj(cuerpo.contact) ? { ...cuerpo, ...cuerpo.contact } : cuerpo;
  const custom = obj(cuerpo.customData);
  const pago = { ...obj(cuerpo.order), ...obj(cuerpo.invoice), ...obj(cuerpo.payment), ...obj(cuerpo.opportunity) };
  const importe =
    aCentimos(primero(custom, ["importe", "amount", "valor"])) ||
    aCentimos(primero(pago, ["total_amount", "totalAmount", "amount", "amount_paid", "monetary_value", "monetaryValue", "value", "total"])) ||
    aCentimos(primero(cuerpo, ["amount", "total_amount", "lead_value", "opportunity_value", "monetary_value"]));
  if (!importe) return null;
  const email = primero(contacto, ["email"]).toLowerCase();
  const telefono = primero(contacto, ["phone", "phone_number"]);
  const contactId = primero(contacto, ["contact_id", "contactId"]);
  const estadoTxt = (primero(custom, ["estado", "status"]) || primero(pago, ["status", "payment_status"])).toLowerCase();
  const fecha = fechaDe(primero(pago, ["created_at", "createdAt", "date", "paid_at"]) || primero(cuerpo, ["date_created", "dateCreated"]));
  const externalId =
    primero(custom, ["id", "venta_id", "transaction_id"]) ||
    primero(pago, ["transaction_id", "transactionId", "id", "order_id", "invoice_id", "_id"]) ||
    `${contactId || email || telefono}-${fecha.toISOString().slice(0, 10)}-${importe}`;
  return {
    externalId: limpio(externalId, 200),
    importe,
    moneda: moneda(primero(custom, ["moneda", "currency"]) || primero(pago, ["currency"])),
    producto: limpio(primero(custom, ["producto", "product"]) || primero(pago, ["product_name", "name", "title"]), 200),
    email: limpio(email, 160),
    telefono: limpio(telefono, 40),
    nombre: limpio(
      primero(contacto, ["full_name", "fullName", "name", "contact_name"]) ||
        [primero(contacto, ["first_name", "firstName"]), primero(contacto, ["last_name", "lastName"])].filter(Boolean).join(" "),
      120
    ),
    estado: /refund|reembols|devuel/.test(estadoTxt) ? "reembolsada" : "pagada",
    fecha,
    ref: buscarRef(cuerpo),
  };
}

// ---------------------------------------------------------------------------
// Webhook generico (Zapier, Make, una pasarela cualquiera)
// ---------------------------------------------------------------------------

export function leerVentaGenerica(cuerpo: unknown): VentaLeida | null {
  if (!esObj(cuerpo)) return null;
  const importe = aCentimos(primero(cuerpo, ["importe", "amount", "precio", "price", "total", "valor"]));
  const email = primero(cuerpo, ["email", "correo"]).toLowerCase();
  const telefono = primero(cuerpo, ["telefono", "phone", "movil", "whatsapp"]);
  if (!importe || (!email && !telefono && !buscarRef(cuerpo))) return null;
  const fecha = fechaDe(primero(cuerpo, ["fecha", "date", "created_at"]));
  const estadoTxt = primero(cuerpo, ["estado", "status"]).toLowerCase();
  return {
    externalId: limpio(primero(cuerpo, ["id", "venta_id", "transaction_id", "order_id"]) || `${email || telefono}-${fecha.toISOString()}-${importe}`, 200),
    importe,
    moneda: moneda(primero(cuerpo, ["moneda", "currency"])),
    producto: limpio(primero(cuerpo, ["producto", "product"]), 200),
    email: limpio(email, 160),
    telefono: limpio(telefono, 40),
    nombre: limpio(primero(cuerpo, ["nombre", "name"]), 120),
    estado: /refund|reembols|devuel/.test(estadoTxt) ? "reembolsada" : "pagada",
    fecha,
    ref: buscarRef(cuerpo),
  };
}

export function leerVenta(fuente: FuenteVenta, cuerpo: unknown): VentaLeida | null {
  if (fuente === "hotmart") return leerVentaHotmart(cuerpo);
  if (fuente === "stripe") return leerVentaStripe(cuerpo);
  if (fuente === "ghl") return leerVentaGhl(cuerpo);
  return leerVentaGenerica(cuerpo);
}

export const NOMBRE_FUENTE: Record<string, string> = {
  hotmart: "Hotmart",
  stripe: "Stripe",
  ghl: "GoHighLevel",
  webhook: "Otra herramienta",
  manual: "A mano",
};
