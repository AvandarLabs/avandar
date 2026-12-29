type HatchOptions = {
  x: number;
  y: number;
  width: number;
  height: number;
  numCrosses: number;
};

/** Crossed lines that fill a box, as a row of equal crosses. */
export function getHatchPath({
  x,
  y,
  width,
  height,
  numCrosses,
}: Readonly<HatchOptions>): string {
  const step = width / numCrosses;
  return Array.from({ length: numCrosses }, (_, index) => {
    const left = x + index * step;
    return `M${left} ${y} l${step} ${height} M${left + step} ${y} l${-step} ${height}`;
  }).join(" ");
}
