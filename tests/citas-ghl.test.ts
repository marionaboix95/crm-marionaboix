import { describe, expect, it } from "vitest";
import { leerCitaGhl, tituloAvisoAgenda } from "@/lib/citas-ghl";

describe("leerCitaGhl", () => {
  it("lee el formato de workflow (calendar + contacto en la raiz)", () => {
    const c = leerCitaGhl({
      contact_id: "abc",
      first_name: "Laura",
      last_name: "Pérez",
      email: "Laura@Mail.com",
      phone: "+34 600 11 22 33",
      calendar: {
        id: "apt1",
        calendarName: "Llamada de valoración",
        startTime: "2026-12-16T10:00:00+01:00",
        endTime: "2026-12-16T10:30:00+01:00",
        appoinmentStatus: "confirmed",
      },
    });
    expect(c).not.toBeNull();
    expect(c!.externalId).toBe("apt1");
    expect(c!.nombre).toBe("Laura Pérez");
    expect(c!.email).toBe("laura@mail.com");
    expect(c!.estado).toBe("confirmada");
    expect(c!.inicio.toISOString()).toBe("2026-12-16T09:00:00.000Z");
    expect(c!.calendario).toBe("Llamada de valoración");
  });

  it("detecta cancelaciones y no-shows", () => {
    const base = { full_name: "X", calendar: { id: "1", startTime: "2026-12-16T10:00:00Z" } };
    expect(leerCitaGhl({ ...base, calendar: { ...base.calendar, status: "cancelled" } })!.estado).toBe("cancelada");
    expect(leerCitaGhl({ ...base, calendar: { ...base.calendar, status: "noshow" } })!.estado).toBe("no_asistio");
    expect(leerCitaGhl({ ...base, calendar: { ...base.calendar, status: "showed" } })!.estado).toBe("realizada");
  });

  it("rechaza lo que no trae fecha de inicio", () => {
    expect(leerCitaGhl({ first_name: "X" })).toBeNull();
    expect(leerCitaGhl(null)).toBeNull();
    expect(leerCitaGhl({ calendar: { startTime: "no es fecha" } })).toBeNull();
  });

  it("usa contact_id + fecha si no hay id de cita", () => {
    const c = leerCitaGhl({ contact_id: "k9", appointment: { startTime: "2026-12-16T10:00:00Z" } });
    expect(c!.externalId).toBe("k9-2026-12-16T10:00:00.000Z");
  });
});

describe("aviso de nueva agenda", () => {
  it("nombra a la persona si el calendario es suyo y si no al equipo", () => {
    expect(tituloAvisoAgenda("Tu negocio online: llamada con Mariona")).toBe("Nueva agenda para Mariona");
    expect(tituloAvisoAgenda("Tu paso a paso personalizado")).toBe("Nueva agenda para tu equipo");
    expect(tituloAvisoAgenda(null)).toBe("Nueva agenda para tu equipo");
  });
});
