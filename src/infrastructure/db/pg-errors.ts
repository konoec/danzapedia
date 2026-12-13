export interface PgErrorInfo {
  code?: string;
  constraint?: string;
}

export function getPgErrorInfo(error: unknown): PgErrorInfo {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const record = current as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code : undefined;
    const constraint =
      typeof record.constraint === "string" ? record.constraint : undefined;
    if (code) {
      return { code, constraint };
    }
    current = record.cause;
  }
  return {};
}

export const PG_ERROR_RESTRICT_VIOLATION = "23001";
export const PG_ERROR_UNIQUE_VIOLATION = "23505";
export const PG_ERROR_FOREIGN_KEY_VIOLATION = "23503";
export const PG_ERROR_CHECK_VIOLATION = "23514";
