import { describe, expect, it } from "vitest";
import { buildCSV, escapeCSV } from "@/lib/csv";

describe("exportar CSV", () => {
  it("neutraliza celdas que Excel ejecutaria como formula", () => {
    expect(escapeCSV("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(escapeCSV("-2+cmd|' /C calc'!A0")).toBe("'-2+cmd|' /C calc'!A0");
    expect(escapeCSV("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(escapeCSV("\t=1")).toBe("'\t=1");
  });

  it("deja igual el texto normal y escapa comas, comillas y saltos", () => {
    expect(escapeCSV("Ana")).toBe("Ana");
    expect(escapeCSV("+34 600 000 000")).toBe("+34 600 000 000");
    expect(escapeCSV(null)).toBe("");
    expect(escapeCSV("a,b")).toBe('"a,b"');
    expect(escapeCSV('di "hola"')).toBe('"di ""hola"""');
    expect(buildCSV(["N"], [["x\ny"]])).toBe('N\n"x\ny"');
  });
});
