import { describe, expect, it } from "vitest";
import { agentTokenMatches, currentMonthKey, parseLimit, parseMonthParam, toIsoDate } from "./agent-api";

const TOKEN = "t".repeat(40);

describe("agentTokenMatches", () => {
  it("acepta el token correcto con o sin prefijo Bearer", () => {
    expect(agentTokenMatches(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(agentTokenMatches(`bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(agentTokenMatches(TOKEN, TOKEN)).toBe(true);
  });

  it("rechaza tokens incorrectos, vacíos o ausentes", () => {
    expect(agentTokenMatches(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(agentTokenMatches("Bearer ", TOKEN)).toBe(false);
    expect(agentTokenMatches(null, TOKEN)).toBe(false);
  });

  it("queda cerrado si el token esperado no existe o es corto", () => {
    expect(agentTokenMatches(`Bearer ${TOKEN}`, undefined)).toBe(false);
    expect(agentTokenMatches("Bearer corto", "corto")).toBe(false);
  });
});

describe("toIsoDate", () => {
  it("normaliza formatos locales e ISO", () => {
    expect(toIsoDate("05/11/2026")).toBe("2026-11-05");
    expect(toIsoDate("5-1-2026")).toBe("2026-01-05");
    expect(toIsoDate("2026-11-05")).toBe("2026-11-05");
    expect(toIsoDate("2026-11-05T10:00:00Z")).toBe("2026-11-05");
  });

  it("devuelve null para valores no válidos", () => {
    expect(toIsoDate("")).toBeNull();
    expect(toIsoDate(undefined)).toBeNull();
    expect(toIsoDate("noviembre")).toBeNull();
  });
});

describe("parámetros", () => {
  it("calcula el mes según la zona horaria", () => {
    const instant = new Date("2026-12-01T02:00:00Z"); // 30/11 23:00 en Santiago (UTC-3)
    expect(currentMonthKey("America/Santiago", instant)).toBe("2026-11");
    expect(currentMonthKey("UTC", instant)).toBe("2026-12");
  });

  it("valida meses y límites", () => {
    expect(parseMonthParam("2026-11")).toBe("2026-11");
    expect(parseMonthParam("2026-13")).toBeNull();
    expect(parseMonthParam(null)).toBeNull();
    expect(parseLimit(null)).toBe(50);
    expect(parseLimit("10")).toBe(10);
    expect(parseLimit("9999")).toBe(200);
    expect(parseLimit("-3")).toBe(50);
  });
});
