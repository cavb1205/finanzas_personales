/** Convierte la Caja Sistema externa a CLP según el formato configurado por ruta. */
export function scaleMyMoneySystemCash(rawCash: number, scale: number): number {
  if (scale !== 1 && scale !== 1000) throw new Error("La escala de my-money-app no es válida.");
  if (!Number.isFinite(rawCash)) throw new Error("my-money-app devolvió una Caja Sistema inválida.");

  // Algunas rutas expresan miles de CLP con decimales (p. ej. 852,06 = $852.060).
  // Caja Sistema siempre se guarda en pesos enteros.
  const scaledCash = Math.round(rawCash * scale);
  if (!Number.isSafeInteger(scaledCash)) throw new Error("La escala de my-money-app produjo una Caja Sistema inválida.");
  return scaledCash;
}
