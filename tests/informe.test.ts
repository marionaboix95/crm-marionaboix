import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));
import { semanaIso } from "../src/lib/informe";

describe("informe semanal", () => {
  it("calcula la semana ISO", () => {
    expect(semanaIso(new Date("2026-12-14T08:00:00Z"))).toBe("2026-W51");
    expect(semanaIso(new Date("2027-01-01T08:00:00Z"))).toBe("2026-W53");
  });
});
