let counter = 0;

/** Collision-resistant local id. Not security-sensitive; used for row and field keys. */
export function newId(prefix = ''): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}
