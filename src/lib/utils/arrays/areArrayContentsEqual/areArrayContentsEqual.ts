/**
 * Check if two arrays contain the equal elements, regardless of order.
 *
 * Array elements are put in a Set to determine if there is a matching item.
 * By default, the elements are placed into the Set as-is. To handle how an
 * element is hashed, you can pass a `hashFn`.
 *
 * @returns `true` if the arrays contain the same elements, `false` otherwise.
 */
export function areArrayContentsEqual<A>(
  firstArray: readonly A[],
  secondArray: readonly A[],
  hashFn?: (a: A) => unknown,
): boolean {
  if (Object.is(firstArray, secondArray)) {
    return true;
  }

  if (firstArray.length !== secondArray.length) {
    return false;
  }

  const firstArrayAsSet = new Set(hashFn ? firstArray.map(hashFn) : firstArray);

  // Intentionally using a `for...of` loop to exit early and visit sparse slots
  // as `undefined`, matching iterator semantics.
  /* oxlint-disable-next-line avandar/collection-loops --
     Early exit over sparse-aware iteration */
  for (const item of secondArray) {
    const hashedItem = hashFn ? hashFn(item) : item;
    if (!firstArrayAsSet.has(hashedItem)) {
      return false;
    }
  }

  return true;
}
