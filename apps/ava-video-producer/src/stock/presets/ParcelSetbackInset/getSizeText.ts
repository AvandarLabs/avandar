/** A size as it is written, across first and then down. */
export function getSizeText({
  width,
  height,
}: Readonly<{ width: number; height: number }>): string {
  return `${width} × ${height}`;
}
