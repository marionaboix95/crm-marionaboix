import { describe, it, expect } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { canAccessContact, citasVisibles, ownerFilter, visibleOwnerId } from "@/lib/team";
import type { TeamMember } from "@/lib/team";

/**
 * Dos barreras que fallan en silencio si se rompen:
 *  1. CUENTA: nadie ve datos de otra cuenta, ni siquiera un admin (espacios).
 *  2. PROPIETARIO: dentro de su cuenta, el asesor ve solo lo suyo.
 * Si un dia `ownerFilter` dejara de filtrar por cuenta, las pantallas cargarian igual,
 * con datos de otros clientes. Por eso se comprueba aqui sin base.
 */

const CUENTA_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const CUENTA_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

function miembro(role: "admin" | "asesor", tenantId = CUENTA_A): TeamMember {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    email: "persona@ejemplo.com",
    name: "Persona",
    role,
    active: true,
    tenantId,
    rolCuenta: role === "admin" ? "administrador" : "equipo",
    esSuperadmin: false,
    debeCambiarClave: false,
    soloLectura: false,
    vistaAdministradora: false,
  };
}

const enSql = (m: TeamMember) => new PgDialect().sqlToQuery(ownerFilter(m));

describe("aislamiento por cuenta", () => {
  it("el administrador filtra por SU cuenta", () => {
    const { sql, params } = enSql(miembro("admin"));
    expect(sql).toContain("tenant_id");
    expect(params).toContain(CUENTA_A);
    expect(params).not.toContain(CUENTA_B);
  });

  it("el asesor filtra por su cuenta y por su id", () => {
    const m = miembro("asesor");
    const { sql, params } = enSql(m);
    expect(sql).toContain("tenant_id");
    expect(sql).toContain("owner_id");
    expect(params).toContain(CUENTA_A);
    expect(params).toContain(m.id);
  });

  it("un contacto de otra cuenta es inaccesible, aunque seas admin", () => {
    const admin = miembro("admin");
    expect(canAccessContact(admin, { ownerId: null, tenantId: CUENTA_B })).toBe(false);
    expect(canAccessContact(admin, { ownerId: admin.id, tenantId: CUENTA_B })).toBe(false);
    expect(canAccessContact(admin, { ownerId: null, tenantId: CUENTA_A })).toBe(true);
  });

  it("el asesor solo accede a lo suyo dentro de su cuenta", () => {
    const m = miembro("asesor");
    expect(canAccessContact(m, { ownerId: m.id, tenantId: CUENTA_A })).toBe(true);
    expect(canAccessContact(m, { ownerId: "otro", tenantId: CUENTA_A })).toBe(false);
    expect(canAccessContact(m, { ownerId: m.id, tenantId: CUENTA_B })).toBe(false);
  });
});

describe("visibilidad por rol", () => {
  it("el administrador no lleva filtro de propietario", () => {
    expect(visibleOwnerId(miembro("admin"))).toBeUndefined();
  });

  it("un rol desconocido no se trata como administrador", () => {
    const raro = { ...miembro("asesor"), role: "lo-que-sea" } as unknown as TeamMember;
    expect(enSql(raro).sql).toContain("owner_id");
    expect(visibleOwnerId(raro)).toBe(raro.id);
  });
});

describe("citas visibles", () => {
  const citasSql = (m: TeamMember) => new PgDialect().sqlToQuery(citasVisibles(m));

  it("el admin ve las citas de su cuenta y de ninguna otra", () => {
    const { sql, params } = citasSql(miembro("admin"));
    expect(sql).toContain("tenant_id");
    expect(params).toContain(CUENTA_A);
    expect(params).not.toContain(CUENTA_B);
    expect(sql).not.toContain("owner_id");
  });

  it("el asesor ve solo las citas de sus contactos o sin contacto", () => {
    const m = miembro("asesor");
    const { sql, params } = citasSql(m);
    expect(sql).toContain("tenant_id");
    expect(sql).toContain("owner_id");
    expect(sql).toContain("is null");
    expect(params).toContain(CUENTA_A);
    expect(params).toContain(m.id);
  });
});
