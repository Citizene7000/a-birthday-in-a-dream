export const between = (min: number, max: number): number => min + Math.random() * (max - min);

export function makeItems<T>(count: number, create: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => create(index));
}

/** Fewer decorations on small screens. */
export function scaledCount(count: number): number {
  const narrow = typeof window !== 'undefined' && window.innerWidth < 640;
  return narrow ? Math.ceil(count * 0.6) : count;
}
