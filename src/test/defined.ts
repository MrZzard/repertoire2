/**
 * For tests only: the value a test's setup expects to be there, narrowed to its non-null type.
 * `what` names it in the error a missing value raises.
 */
export function defined<T>(value: T, what: string): NonNullable<T> {
  if (value === undefined || value === null)
    throw new Error(`expected ${what}, got ${value}`);
  return value;
}
