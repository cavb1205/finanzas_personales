/**
 * Mensaje de error apto para mostrar al usuario.
 *
 * Los errores de negocio (lanzados con `new Error("mensaje en español")`) se
 * devuelven tal cual. Los errores internos —de PostgreSQL, red o configuración,
 * que traen un `code` como "23505" o "ECONNREFUSED"— se registran en el
 * servidor y se reemplazan por el mensaje genérico, para no exponer tablas,
 * restricciones ni variables de entorno.
 */
export function publicErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && !isInternalError(error)) return error.message;
  console.error("[api]", error);
  return fallback;
}

function isInternalError(error: Error): boolean {
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" || typeof code === "number") return true;
  return /env var|DATABASE_|ECONN|ETIMEDOUT|ENOTFOUND|getaddrinfo|relation "|column "|syntax error/i.test(error.message);
}
