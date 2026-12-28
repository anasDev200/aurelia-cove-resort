import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '../../lib/api';

/** Puts server field errors on their inputs; returns a message for anything that is not field-specific. */
export function applyServerError<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>, fields: string[]): string {
  if (!(err instanceof ApiError)) return 'Something went wrong. Please try again.';
  let placed = false;
  for (const e of err.errors) {
    if (fields.includes(e.path)) {
      setError(e.path as Path<T>, { type: 'server', message: e.message });
      placed = true;
    }
  }
  return placed ? '' : err.message;
}
