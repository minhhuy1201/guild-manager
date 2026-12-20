/** Keys whose value is never written to the log, whatever it holds. */
const SECRET_KEY = /(token|secret|password|authorization|cookie|signature)/i;

/** Shown in place of a secret. */
export const REDACTED = '[redacted]';

/** Longest string kept whole; a screenshot or a scene is cut here. */
export const MAX_STRING_LENGTH = 200;

/** Most items of an array kept. */
export const MAX_ARRAY_ITEMS = 20;

/** Deepest nesting kept. */
export const MAX_DEPTH = 5;

/** Largest serialised payload kept; a bigger one is replaced by the names of its top-level keys. */
export const MAX_PAYLOAD_BYTES = 8000;

/**
 * Shrink one value for the log: secrets removed, long text cut, deep or long structures trimmed.
 * @param value - Any JSON value
 * @param depth - How deep this value already sits
 * @returns The trimmed copy
 */
function shrink(value: unknown, depth: number): unknown {
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…[+${value.length - MAX_STRING_LENGTH}]`
      : value;
  }

  if (typeof value !== 'object' || value === null) return value;
  if (depth >= MAX_DEPTH) return '[…]';

  if (Array.isArray(value)) {
    const kept = value
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item: unknown) => shrink(item, depth + 1));

    return value.length > MAX_ARRAY_ITEMS
      ? [...kept, `[+${value.length - MAX_ARRAY_ITEMS} items]`]
      : kept;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SECRET_KEY.test(key) ? REDACTED : shrink(item, depth + 1),
    ]),
  );
}

/**
 * What an audit entry keeps of a request body: no secret, no long text, bounded in size.
 * @param body - The request body, or any value
 * @returns The trimmed copy, or undefined when there is nothing to keep
 */
export function redactPayload(body: unknown): unknown {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'object' && Object.keys(body).length === 0) {
    return undefined;
  }

  const shrunk = shrink(body, 0);
  if (JSON.stringify(shrunk).length <= MAX_PAYLOAD_BYTES) return shrunk;

  return {
    truncated: true,
    keys: typeof shrunk === 'object' && shrunk ? Object.keys(shrunk) : [],
  };
}
