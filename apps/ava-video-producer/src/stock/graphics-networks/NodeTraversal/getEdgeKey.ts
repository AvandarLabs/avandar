/** Names a directed pair, so an edge and its hops share one geometry. */
export function getEdgeKey({
  fromIndex,
  toIndex,
}: Readonly<{ fromIndex: number; toIndex: number }>): string {
  return `${fromIndex}-${toIndex}`;
}
