export interface DomainValidationError {
  field: string;
  code: string;
  message: string;
}

export type DomainResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: DomainValidationError[] };

export function ok<T>(value: T): DomainResult<T> {
  return { ok: true, value };
}

export function fail<T = never>(
  errors: DomainValidationError[],
): DomainResult<T> {
  return { ok: false, errors };
}

export function failSingle<T = never>(
  field: string,
  code: string,
  message: string,
): DomainResult<T> {
  return fail([{ field, code, message }]);
}
