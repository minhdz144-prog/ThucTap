export function expandMockRows<T>(source: T[], total: number, clone: (row: T, index: number) => T) {
  return Array.from({ length: total }, (_, index) =>
    index < source.length ? source[index] : clone(source[index % source.length], index)
  );
}
