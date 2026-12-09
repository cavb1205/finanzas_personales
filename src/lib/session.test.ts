import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SESSION_MAX_AGE_SECONDS, constantTimeEquals, createSessionToken, verifySessionToken } from "./session";

const ORIGINAL_ENV = { ...process.env };

describe("session", () => {
  beforeEach(() => {
    process.env.MICAJA_AUTH_TOKEN = "clave-de-prueba-suficientemente-larga-1234";
    delete process.env.MICAJA_SESSION_SECRET;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("la cookie no contiene la clave de acceso", () => {
    const token = createSessionToken();
    expect(token).not.toContain(process.env.MICAJA_AUTH_TOKEN);
    expect(verifySessionToken(token)).toBe(true);
  });

  it("rechaza tokens alterados, vacíos o con la clave en claro", () => {
    const token = createSessionToken();
    const tampered = token.replace(/.$/, (char) => (char === "A" ? "B" : "A"));
    expect(verifySessionToken(tampered)).toBe(false);
    expect(verifySessionToken("")).toBe(false);
    expect(verifySessionToken(undefined)).toBe(false);
    expect(verifySessionToken(process.env.MICAJA_AUTH_TOKEN)).toBe(false);
  });

  it("expira después del tiempo máximo", () => {
    const now = Date.now();
    const token = createSessionToken(now);
    expect(verifySessionToken(token, now + (SESSION_MAX_AGE_SECONDS - 60) * 1000)).toBe(true);
    expect(verifySessionToken(token, now + (SESSION_MAX_AGE_SECONDS + 1) * 1000)).toBe(false);
  });

  it("cambiar la clave invalida las sesiones abiertas", () => {
    const token = createSessionToken();
    process.env.MICAJA_AUTH_TOKEN = "otra-clave-distinta-suficientemente-larga-99";
    expect(verifySessionToken(token)).toBe(false);
  });

  it("sin secreto configurado nunca autentica", () => {
    const token = createSessionToken();
    delete process.env.MICAJA_AUTH_TOKEN;
    expect(verifySessionToken(token)).toBe(false);
  });

  it("compara textos en tiempo constante", () => {
    expect(constantTimeEquals("abc", "abc")).toBe(true);
    expect(constantTimeEquals("abc", "abcd")).toBe(false);
  });
});
